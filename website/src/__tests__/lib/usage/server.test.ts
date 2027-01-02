// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  ALLOWED_ORIGINS,
  CHOICE_COOKIE,
  MAX_BODY_BYTES,
  USAGE_URLS,
  VISITOR_COOKIE,
  VISIT_COOKIE,
} from "@/lib/usage/contract";
import { usageHandler } from "@/lib/usage/server";

const [www, app] = ALLOWED_ORIGINS;
const key = Buffer.alloc(32, 7);
const settings = {
  USAGE_COLLECTION: "on",
  USAGE_GA_MEASUREMENT_ID: "G-ABC123",
  USAGE_GA_API_SECRET: "private&test",
  USAGE_COOKIE_KEY: key.toString("base64"),
};
const start = Date.UTC(2026, 0, 1);
const yes = '{"protocol":1,"purpose":1,"choice":"yes"}';
const no = yes.replace("yes", "no");
const view = '{"protocol":1,"event":"page_view","page":"about"}';
const calculator = view.replace("about", "calculator_build");
const attrs = "Path=/api/usage; Secure; HttpOnly; SameSite=Lax";
const expires = "Expires=Wed, 01 Jul 2026 23:59:59 GMT";
const clearVisit = `${VISIT_COOKIE}=; ${attrs}; Max-Age=0`;
const choiceAttrs = `Domain=policyengine.org; Path=/; Secure; SameSite=Lax; ${expires}`;
const refusal = [
  `${VISITOR_COOKIE}=; ${attrs}; Max-Age=0`,
  clearVisit,
  `${CHOICE_COOKIE}=1.no.2026-07-01; ${choiceAttrs}`,
];
const consent = `${CHOICE_COOKIE}=1.yes.2026-07-01`;

function signed(kind: string, data: string) {
  const mac = createHmac("sha256", key)
    .update(kind + ":" + data)
    .digest("base64url");
  return data + "." + mac;
}

const visitor = signed(VISITOR_COOKIE, "1.2.1.2026-07-01");
const identity = `${VISITOR_COOKIE}=${visitor}`;
const cookie = `${identity}; ${consent}`;
const visitId = "132913618732236";
const visit = signed(VISIT_COOKIE + ":1.2", visitId + "." + start / 1000);
const firstVisit = `${VISIT_COOKIE}=${visit}; ${attrs}; Max-Age=1800`;
const unexpected = vi.fn();

beforeEach(() => {
  unexpected.mockClear();
  vi.stubGlobal("fetch", unexpected);
  vi.stubGlobal("console", new Proxy(console, { get: () => unexpected }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  expect(unexpected).not.toHaveBeenCalled();
});

type Fields = Record<string, string | undefined>;

function fixture() {
  const env: Fields = { ...settings };
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response());
  let now = start;
  let counter = 0;
  const deps = {
    settings: () => env,
    clock: () => new Date(now),
    send,
    random: vi.fn(() => {
      const bytes = Buffer.alloc(16);
      bytes.writeBigUInt64BE(BigInt(++counter));
      bytes.writeBigUInt64BE(BigInt(++counter), 8);
      return bytes;
    }),
    defer: (work: () => Promise<void>) => void work(),
  };
  const choice = usageHandler("choice", deps);
  const events = usageHandler("events", deps);
  const policy = usageHandler("policy", deps);
  async function post(
    path: "choice" | "events",
    body: BodyInit,
    fields: Fields = {},
  ) {
    const headers = new Headers({
      origin: www,
      "content-type": "application/json",
      cookie,
    });
    for (const [name, value] of Object.entries(fields)) {
      if (value === undefined) headers.delete(name);
      else headers.set(name, value);
    }
    const init = { method: "POST", body, headers, duplex: "half" };
    const request = new Request(USAGE_URLS[path], init);
    const result = await (path === "choice" ? choice : events)(request);
    expect(result.status).toBe(204);
    expect(await result.text()).toBe("");
    return result.headers.getSetCookie();
  }
  return {
    env,
    send,
    policy,
    random: deps.random,
    at: (seconds: number) => (now = start + seconds * 1000),
    choose: (fields?: Fields, body: BodyInit = yes) =>
      post("choice", body, fields),
    event: (fields?: Fields, body: BodyInit = view) =>
      post("events", body, fields),
  };
}

test.each([
  ...Object.keys(settings).map((name) => [name, undefined]),
  ["USAGE_COLLECTION", "ON"],
  ["USAGE_GA_MEASUREMENT_ID", "G-lower"],
  ["USAGE_GA_MEASUREMENT_ID", "G-"],
  ["USAGE_GA_MEASUREMENT_ID", "X-123"],
  ["USAGE_GA_API_SECRET", ""],
  ["USAGE_COOKIE_KEY", Buffer.alloc(31).toString("base64")],
  ["USAGE_COOKIE_KEY", settings.USAGE_COOKIE_KEY + "!"],
])("invalid %s (%s) leaves only No", async (name, value) => {
  const f = fixture();
  f.env[name!] = value;
  const res = await f.policy(new Request(USAGE_URLS.policy));
  expect((await res.json()).enabled).toBe(false);
  expect(await f.choose()).toEqual([]);
  expect(await f.event()).toEqual([]);
  expect(await f.choose({}, no)).toEqual(refusal);
  expect(f.send).not.toHaveBeenCalled();
  expect(f.random).not.toHaveBeenCalled();
});

test.each([
  { origin: undefined },
  { origin: "null" },
  { origin: www + ".example" },
  { origin: app + "/" },
  { "sec-fetch-site": "cross-site" },
  { "sec-fetch-site": "none" },
  { "content-type": undefined },
  { "content-type": "text/plain" },
  { "content-type": "application/jsonp" },
])("rejects both POSTs with %j", async (fields) => {
  const f = fixture();
  expect(await f.choose(fields)).toEqual([]);
  expect(await f.choose(fields, no)).toEqual([]);
  expect(await f.event(fields)).toEqual([]);
  expect(f.send).not.toHaveBeenCalled();
});

test("GPC overrides Yes and suppresses events only for exact 1", async () => {
  const f = fixture();
  const gpc = { "sec-gpc": "1" };
  expect(await f.choose(gpc)).toEqual(refusal);
  expect(await f.choose(gpc, no)).toEqual(refusal);
  expect(await f.event(gpc)).toEqual([]);
  expect(f.send).not.toHaveBeenCalled();
  expect(await f.event({ "sec-gpc": "01" })).toEqual([firstVisit]);
  f.env.USAGE_COLLECTION = "off";
  expect(await f.choose(gpc)).toEqual(refusal);
});

const expired = signed(VISITOR_COOKIE, "1.2.1.2025-12-31");
test.each([undefined, "foreign=123", cookie, cookie.replace(visitor, expired)])(
  "No always clears server cookies with %s",
  async (cookie) => {
    const f = fixture();
    expect(await f.choose({ cookie }, no)).toEqual(refusal);
    expect(f.random).not.toHaveBeenCalled();
    expect(f.send).not.toHaveBeenCalled();
  },
);

test("each Yes replaces the visitor and clears the visit", async () => {
  const f = fixture();
  for (const client of ["1.2", "3.4"]) {
    const value = signed(VISITOR_COOKIE, client + ".1.2026-07-01");
    expect(await f.choose({ "sec-fetch-site": "same-origin" })).toEqual([
      `${VISITOR_COOKIE}=${value}; ${attrs}; ${expires}`,
      clearVisit,
      `${consent}; ${choiceAttrs}`,
    ]);
  }
  expect(f.send).not.toHaveBeenCalled();
});

for (const path of ["choose", "event"] as const) {
  test(`${path} cancels a stream as soon as bytes exceed the cap`, async () => {
    const f = fixture();
    const cancel = vi.fn();
    let reads = 0;
    const stream = new ReadableStream(
      {
        pull(controller) {
          if (++reads > 2) return controller.error(new Error());
          const text = reads === 1 ? "é".repeat(MAX_BODY_BYTES / 2) : "x";
          controller.enqueue(new TextEncoder().encode(text));
        },
        cancel,
      },
      { highWaterMark: 0 },
    );
    expect(await f[path]({}, stream)).toEqual([]);
    expect(reads).toBe(2);
    expect(cancel).toHaveBeenCalledOnce();
    expect(f.send).not.toHaveBeenCalled();
  });

  test(`${path} rejects broken streams and invalid requests`, async () => {
    const f = fixture();
    const broken = new ReadableStream({
      start: (controller) => controller.error(new Error("private")),
    });
    const valid = path === "choose" ? yes : view;
    for (const body of [broken, "{", valid + " ", valid.replace("1", "2")]) {
      expect(await f[path]({}, body)).toEqual([]);
    }
    expect(f.send).not.toHaveBeenCalled();
  });
}

function mutations(value: string) {
  const parts = value.split(".");
  return parts.map((part, index) => {
    const changed = [...parts];
    changed[index] = (part[0] === "2" ? "3" : "2") + part.slice(1);
    return changed.join(".");
  });
}

test.each([
  undefined,
  identity,
  consent,
  cookie + "; " + identity,
  cookie + "; " + consent,
  cookie.replace("yes", "no"),
  cookie.replace("yes", "yex"),
  cookie.replace("1.yes", "2.yes"),
  cookie.replace("yes.2026", "yes.2025"),
  cookie.replace(visitor, visit),
  cookie.replace(visitor, signed(VISITOR_COOKIE, "1.2.2.2026-07-01")),
  cookie.replace(visitor, signed(VISITOR_COOKIE, "1.2.1.2025-12-31")),
  cookie.replace(visitor, signed(VISITOR_COOKIE, "1.2.1.2026-02-30")),
  ...mutations(visitor).map((value) => cookie.replace(visitor, value)),
])("rejects invalid permission or identity %s", async (cookie) => {
  const f = fixture();
  expect(await f.event({ cookie })).toEqual([]);
  expect(f.send).not.toHaveBeenCalled();
});

test.each([
  visitor,
  [1, 2]
    .map(() => signed(VISIT_COOKIE + ":1.2", "42." + start / 1000))
    .join("; " + VISIT_COOKIE + "="),
  signed(VISIT_COOKIE + ":3.4", "42." + start / 1000),
  signed(VISIT_COOKIE + ":1.2", "42." + (start / 1000 + 1)),
  ...mutations(signed(VISIT_COOKIE + ":1.2", "42." + start / 1000)),
])("ignores unrelated or invalid visit %s", async (value) => {
  const f = fixture();
  const header = cookie + "; " + VISIT_COOKIE + "=" + value;
  expect(await f.event({ cookie: header })).toEqual([firstVisit]);
  expect(f.send).toHaveBeenCalledOnce();
});

test("tabs agree, idle expiry is inclusive and renewal slides", async () => {
  const f = fixture();
  expect(await f.event()).toEqual([firstVisit]);
  expect(await f.event()).toEqual([firstVisit]);
  const header = { cookie: cookie + "; " + VISIT_COOKIE + "=" + visit };
  f.at(1800);
  const renewed = signed(
    VISIT_COOKIE + ":1.2",
    visitId + "." + (start / 1000 + 1800),
  );
  expect(await f.event(header)).toEqual([
    `${VISIT_COOKIE}=${renewed}; ${attrs}; Max-Age=1800`,
  ]);
  f.at(1801);
  expect((await f.event(header))[0]).not.toContain(visitId);
  expect(f.send).toHaveBeenCalledTimes(4);
});

test("UTC midnight ends the last day of permission", async () => {
  const f = fixture();
  const midnight = (Date.UTC(2026, 6, 2) - start) / 1000;
  f.at(midnight - 1);
  expect(await f.event()).toHaveLength(1);
  f.at(midnight);
  expect(await f.event()).toEqual([]);
  expect(f.send).toHaveBeenCalledOnce();
});

test("only the right origin can send each page kind", async () => {
  const f = fixture();
  expect(await f.event({ origin: app })).toEqual([]);
  expect(await f.event({}, calculator)).toEqual([]);
  expect(f.send).not.toHaveBeenCalled();
  expect(await f.event({ origin: app }, calculator)).toEqual([firstVisit]);
  expect(f.send).toHaveBeenCalledOnce();
});

test("only 60 accepted views per visitor in a rolling minute", async () => {
  const f = fixture();
  f.at(59);
  for (let i = 0; i < 60; i++) expect(await f.event()).toHaveLength(1);
  f.at(60);
  expect(await f.event()).toEqual([]);
  expect(f.send).toHaveBeenCalledTimes(60);
  const other = signed(VISITOR_COOKIE, "3.4.1.2026-07-01");
  expect(
    await f.event({ cookie: cookie.replace(visitor, other) }),
  ).toHaveLength(1);
  f.at(119);
  expect(await f.event()).toHaveLength(1);
  expect(f.send).toHaveBeenCalledTimes(62);
});

test.each([
  ["US", "US"],
  ["GB", "UK"],
  ["FR", "EU_EEA_CH"],
  ["IS", "EU_EEA_CH"],
  ["LI", "EU_EEA_CH"],
  ["NO", "EU_EEA_CH"],
  ["CH", "EU_EEA_CH"],
  ["CA", "other"],
  ["USA", "unknown"],
  ["1!", "unknown"],
  [undefined, "unknown"],
])("sends only approved bytes for country %s", async (code, region) => {
  const f = fixture();
  const timeout = vi.spyOn(AbortSignal, "timeout");
  const fields = {
    "x-vercel-ip-country": code,
    "x-forwarded-for": "192.0.2.1",
    "user-agent": "private browser",
    referer: "https://example.org/private",
    authorization: "Bearer private",
    cookie: cookie + "; private=secret",
  };
  expect(await f.event(fields)).toEqual([firstVisit]);
  expect(timeout).toHaveBeenCalledWith(2000);
  expect(f.send).toHaveBeenCalledExactlyOnceWith(
    "https://www.google-analytics.com/mp/collect?measurement_id=G-ABC123&api_secret=private%26test",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: timeout.mock.results[0].value,
      body:
        '{"client_id":"1.2","consent":{"ad_user_data":"DENIED","ad_personalization":"DENIED"},' +
        '"events":[' +
        '{"name":"page_view","params":{"session_id":"132913618732236","engagement_time_msec":1,' +
        `"pe_page":"about","pe_country":"${region}","page_title":"about",` +
        '"page_location":"https://www.policyengine.org/usage/about"}}]}',
    },
  );
});

test.each(["failure", "redirect", "slow", "throw", "500"])(
  "Google %s never affects the reply or causes a retry",
  async (mode) => {
    const f = fixture();
    const read = vi.fn();
    f.send.mockImplementation((_url, init) => {
      if (mode === "throw") throw new Error("private");
      if (mode === "slow") return new Promise(() => {});
      if (
        mode === "failure" ||
        (mode === "redirect" && init?.redirect === "error")
      )
        return Promise.reject(new Error("private"));
      const response = new Response(null, { status: 500 });
      Object.defineProperty(response, "body", { get: read });
      return Promise.resolve(response);
    });
    expect(await f.event()).toEqual([firstVisit]);
    expect(f.send).toHaveBeenCalledOnce();
    expect(read).not.toHaveBeenCalled();
  },
);

test("refusals before parsing leave the event stream unread", async () => {
  const f = fixture();
  for (const fields of [
    { origin: "null" },
    { "sec-gpc": "1" },
    { cookie: consent },
    { cookie: identity },
    { "content-type": "text/plain" },
    {},
  ]) {
    if (!Object.keys(fields).length) f.env.USAGE_COLLECTION = "off";
    const pull = vi.fn((controller) => controller.close());
    const stream = new ReadableStream({ pull }, { highWaterMark: 0 });
    expect(await f.event(fields, stream)).toEqual([]);
    expect(pull).not.toHaveBeenCalled();
  }
  expect(f.send).not.toHaveBeenCalled();
});

test("split JSON with charset is accepted on both endpoints", async () => {
  const f = fixture();
  const fields = { "content-type": "application/json; charset=utf-8" };
  const split = (text: string) =>
    new ReadableStream({
      start(controller) {
        for (const char of text)
          controller.enqueue(new TextEncoder().encode(char));
        controller.close();
      },
    });
  expect(await f.choose(fields, split(yes))).toHaveLength(3);
  expect(await f.event(fields, split(view))).toEqual([firstVisit]);
  expect(f.send).toHaveBeenCalledOnce();
});
