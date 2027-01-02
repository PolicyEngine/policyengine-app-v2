import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import {
  CHOICE_COOKIE,
  MAX_BODY_BYTES,
  PROTOCOL,
  PURPOSE,
  SERVER_COOKIE_PATH,
  USAGE_ORIGIN,
  VISIT_COOKIE,
  VISIT_IDLE_SECONDS,
  VISITOR_COOKIE,
  formatChoice,
  isAllowedOrigin,
  lastDayOf,
  parseChoice,
  parseChoiceRequest,
  parseEvent,
  permission,
  readCookie,
} from "./contract";

type Endpoint = "policy" | "choice" | "events";
type Settings = Record<string, string | undefined>;
type Config = { id: string; secret: string; key: Buffer };

function config(env: Settings): Config | null {
  const id = env.USAGE_GA_MEASUREMENT_ID;
  const secret = env.USAGE_GA_API_SECRET;
  const encoded = env.USAGE_COOKIE_KEY;
  if (
    env.USAGE_COLLECTION !== "on" ||
    !id ||
    !/^G-[A-Z0-9]+$/.test(id) ||
    !secret?.trim() ||
    !encoded
  )
    return null;
  const key = Buffer.from(encoded, "base64");
  if (key.length < 32 || key.toString("base64") !== encoded) return null;
  return { id, secret, key };
}

function trusted(headers: Headers) {
  if (!isAllowedOrigin(headers.get("origin"))) return false;
  const site = headers.get("sec-fetch-site");
  return site === null || site === "same-origin" || site === "same-site";
}

async function body(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0];
  if (type?.trim().toLowerCase() !== "application/json") return "";
  const reader = request.body?.getReader();
  if (!reader) return "";
  const bytes = new Uint8Array(MAX_BODY_BYTES);
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.byteLength > MAX_BODY_BYTES) {
      void reader.cancel().catch(() => {});
      return "";
    }
    bytes.set(value, size);
    size += value.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    bytes.subarray(0, size),
  );
}

const serverAttrs = `Path=${SERVER_COOKIE_PATH}; Secure; HttpOnly; SameSite=Lax`;

function signature(key: Buffer, kind: string, data: string) {
  return createHmac("sha256", key)
    .update(`${kind}:${data}`)
    .digest("base64url");
}

function verified(key: Buffer, kind: string, cookie: string | null) {
  if (!cookie) return null;
  const split = cookie.lastIndexOf(".");
  if (split < 1) return null;
  const data = cookie.slice(0, split);
  const actual = Buffer.from(cookie.slice(split + 1));
  const expected = Buffer.from(signature(key, kind, data));
  return actual.length === expected.length && timingSafeEqual(actual, expected)
    ? data
    : null;
}

function visitor(header: string, key: Buffer, today: string) {
  const data = verified(
    key,
    VISITOR_COOKIE,
    readCookie(header, VISITOR_COOKIE),
  );
  if (!data) return null;
  const [a, b, version, day, ...extra] = data.split(".");
  const uint64 = (s: string) =>
    /^(0|[1-9]\d{0,19})$/.test(s) &&
    BigInt(s) <= BigInt("18446744073709551615");
  if (
    extra.length ||
    !uint64(a) ||
    !uint64(b) ||
    version !== String(PURPOSE) ||
    !parseChoice(`${version}.yes.${day}`) ||
    day < today
  )
    return null;
  return `${a}.${b}`;
}

function session(header: string, key: Buffer, client: string, second: number) {
  const kind = `${VISIT_COOKIE}:${client}`;
  const data = verified(key, kind, readCookie(header, VISIT_COOKIE));
  const match = data?.match(/^([1-9]\d*)\.(0|[1-9]\d*)$/);
  const age = second - Number(match?.[2]);
  let id = match?.[1] ?? "";
  if (
    !id ||
    !Number.isSafeInteger(Number(id)) ||
    !(age >= 0 && age <= VISIT_IDLE_SECONDS)
  ) {
    const bucket = Math.floor(second / 1800);
    const digest = createHmac("sha256", client).update(String(bucket)).digest();
    id = String(digest.readUIntBE(0, 6) + 1);
  }
  const value = `${id}.${second}`;
  const signed = `${value}.${signature(key, kind, value)}`;
  return {
    id,
    cookie: `${VISIT_COOKIE}=${signed}; ${serverAttrs}; Max-Age=${VISIT_IDLE_SECONDS}`,
  };
}

function choose(
  headers: Headers,
  settings: Config | null,
  yes: boolean,
  now: Date,
  random: (size: number) => Buffer,
) {
  if (yes && !settings) return;
  const lastDay = lastDayOf(now);
  const expires = new Date(lastDay + "T23:59:59Z").toUTCString();
  let visitorCookie = `${VISITOR_COOKIE}=; ${serverAttrs}; Max-Age=0`;
  if (yes && settings) {
    const bytes = random(16);
    const client = `${bytes.readBigUInt64BE()}.${bytes.readBigUInt64BE(8)}`;
    const data = `${client}.${PURPOSE}.${lastDay}`;
    const signed = `${data}.${signature(settings.key, VISITOR_COOKIE, data)}`;
    visitorCookie = `${VISITOR_COOKIE}=${signed}; ${serverAttrs}; Expires=${expires}`;
  }
  const choice = formatChoice({
    purpose: PURPOSE,
    answer: yes ? "yes" : "no",
    lastDay,
  });
  headers.append("Set-Cookie", visitorCookie);
  headers.append("Set-Cookie", `${VISIT_COOKIE}=; ${serverAttrs}; Max-Age=0`);
  headers.append(
    "Set-Cookie",
    `${CHOICE_COOKIE}=${choice}; Domain=policyengine.org; Path=/; Secure; SameSite=Lax; Expires=${expires}`,
  );
}

const europe = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH".split(
    " ",
  ),
);

function country(code: string | null) {
  if (!code || !/^[a-z]{2}$/i.test(code)) return "unknown";
  const upper = code.toUpperCase();
  if (upper === "US") return "US";
  if (upper === "GB") return "UK";
  return europe.has(upper) ? "EU_EEA_CH" : "other";
}

async function collect(
  send: typeof fetch,
  settings: Config,
  client: string,
  sessionId: string,
  page: string,
  region: string,
) {
  try {
    const url = new URL("https://www.google-analytics.com/mp/collect");
    url.searchParams.set("measurement_id", settings.id);
    url.searchParams.set("api_secret", settings.secret);
    await send(url.href, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: client,
        consent: { ad_user_data: "DENIED", ad_personalization: "DENIED" },
        events: [
          {
            name: "page_view",
            params: {
              session_id: sessionId,
              engagement_time_msec: 1,
              pe_page: page,
              pe_country: region,
              page_title: page,
              page_location: `${USAGE_ORIGIN}/usage/${page}`,
            },
          },
        ],
      }),
    });
  } catch {
    // Neither the URL nor the payload may appear in logs.
  }
}

function limiter() {
  const recent = new Map<string, number[]>();
  return (client: string, now: number) => {
    const times = (recent.get(client) ?? []).filter((t) => now - t < 60000);
    if (times.length >= 60) return false;
    if (!recent.has(client) && recent.size >= 10000) {
      recent.delete(recent.keys().next().value!);
    }
    times.push(now);
    recent.set(client, times);
    return true;
  };
}

export function usageHandler(
  endpoint: Endpoint,
  {
    settings = () => process.env as Settings,
    clock = () => new Date(),
    random = (size: number) => randomBytes(size),
    send = (url, init) => fetch(url, init),
    defer = after,
  }: {
    settings?: () => Settings;
    clock?: () => Date;
    random?: (size: number) => Buffer;
    send?: typeof fetch;
    defer?: (work: () => Promise<void>) => void;
  } = {},
) {
  const allow = limiter();
  const method = endpoint === "policy" ? "GET" : "POST";
  return async (request: Request) => {
    const headers = new Headers({
      "Cache-Control": "no-store",
      Vary: "Origin",
    });
    const incoming = request.headers;
    const origin = incoming.get("origin");
    if (isAllowedOrigin(origin)) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Credentials", "true");
    }
    const empty = () => new Response(null, { status: 204, headers });
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", `${method}, OPTIONS`);
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      return empty();
    }
    if (request.method !== method)
      return new Response(null, { status: 405, headers });

    const policy = (enabled: boolean) =>
      Response.json(
        { protocol: PROTOCOL, purpose: PURPOSE, enabled },
        { headers },
      );
    try {
      const active = config(settings());
      const gpc = () => incoming.get("sec-gpc") === "1";
      if (endpoint === "policy") return policy(!!active && !gpc());
      if (endpoint === "choice") {
        if (!trusted(incoming)) return empty();
        const choice = parseChoiceRequest(await body(request));
        if (choice)
          choose(
            headers,
            active,
            choice.choice === "yes" && !gpc(),
            clock(),
            random,
          );
        return empty();
      }

      if (!active || !trusted(incoming) || gpc()) return empty();
      const now = clock();
      const today = now.toISOString().slice(0, 10);
      const cookies = incoming.get("cookie") ?? "";
      const client = visitor(cookies, active.key, today);
      if (!client) return empty();
      const answer = permission({
        choice: parseChoice(readCookie(cookies, CHOICE_COOKIE) ?? ""),
        today,
        purpose: PURPOSE,
        privacySignal: false,
      });
      if (answer !== "yes") return empty();
      const event = parseEvent(await body(request));
      if (
        !event ||
        event.page.startsWith("calculator_") !== (origin !== USAGE_ORIGIN)
      )
        return empty();
      if (!allow(client, now.getTime())) return empty();
      const second = Math.floor(now.getTime() / 1000);
      const visit = session(cookies, active.key, client, second);
      const region = country(incoming.get("x-vercel-ip-country"));
      headers.append("Set-Cookie", visit.cookie);
      defer(() => collect(send, active, client, visit.id, event.page, region));
    } catch {
      if (endpoint === "policy") return policy(false);
      // Malformed streams and scheduling failures must also stay private.
    }
    return empty();
  };
}
