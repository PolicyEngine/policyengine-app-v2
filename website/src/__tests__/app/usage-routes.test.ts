// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as policy from "@/app/api/usage/policy/route";
import * as choice from "@/app/api/usage/choice/route";
import * as events from "@/app/api/usage/events/route";
import { ALLOWED_ORIGINS, USAGE_URLS } from "@/lib/usage/contract";

const deferred = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after: deferred }));
const unexpected = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", unexpected);
  vi.stubGlobal("console", new Proxy(console, { get: () => unexpected }));
  vi.stubEnv("USAGE_COLLECTION", "on");
  vi.stubEnv("USAGE_GA_MEASUREMENT_ID", "G-123");
  vi.stubEnv("USAGE_GA_API_SECRET", "test");
  vi.stubEnv("USAGE_COOKIE_KEY", Buffer.alloc(32).toString("base64"));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  expect(unexpected).not.toHaveBeenCalled();
});

const methods = [
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "DELETE",
  "PATCH",
  "OPTIONS",
] as const;

for (const [name, route] of Object.entries({ policy, choice, events })) {
  const allowed = name === "policy" ? "GET" : "POST";
  test.each(methods)(`${name} handles %s and CORS`, async (method) => {
    expect(route.runtime).toBe("nodejs");
    expect(route.dynamic).toBe("force-dynamic");
    for (const origin of [
      ...ALLOWED_ORIGINS,
      "https://www.policyengine.org.evil.test",
      "https://app.policyengine.org:443",
      "null",
      "",
    ]) {
      const request = new Request(USAGE_URLS.policy, {
        method,
        headers: origin ? { origin } : {},
      });
      const res = await route[method](request);
      const cors = ALLOWED_ORIGINS.some((value) => value === origin);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("vary")).toBe("Origin");
      expect(res.headers.get("access-control-allow-origin")).toBe(
        cors ? origin : null,
      );
      expect(res.headers.get("access-control-allow-credentials")).toBe(
        cors ? "true" : null,
      );
      expect(res.headers.getSetCookie()).toEqual([]);
      if (method === "OPTIONS") {
        expect(res.status).toBe(204);
        expect(res.headers.get("access-control-allow-methods")).toBe(
          `${allowed}, OPTIONS`,
        );
        expect(res.headers.get("access-control-allow-headers")).toBe(
          "Content-Type",
        );
      } else if (method !== allowed) expect(res.status).toBe(405);
      else expect(res.status).toBe(method === "GET" ? 200 : 204);
    }
    expect(deferred).not.toHaveBeenCalled();
  });
}

test("policy reads settings per request and never reads cookies", async () => {
  const req = new Request(USAGE_URLS.policy);
  const read = vi.spyOn(req.headers, "get");
  for (const [setting, signal, enabled] of [
    ["on", "0", true],
    ["off", "0", false],
    ["on", "1", false],
    ["on", "01", true],
  ] as const) {
    vi.stubEnv("USAGE_COLLECTION", setting);
    req.headers.set("sec-gpc", signal);
    expect(await (await policy.GET(req)).json()).toEqual({
      protocol: 1,
      purpose: 1,
      enabled,
    });
  }
  expect(read.mock.calls.flat().map((key) => key.toLowerCase())).not.toContain(
    "cookie",
  );
});

test("only a permitted view schedules work through Next after", async () => {
  const headers = {
    origin: ALLOWED_ORIGINS[1],
    "content-type": "application/json",
    "sec-fetch-site": "same-site",
  };
  const yes = await choice.POST(
    new Request(USAGE_URLS.choice, {
      method: "POST",
      headers,
      body: '{"protocol":1,"purpose":1,"choice":"yes"}',
    }),
  );
  const cookie = yes.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .join("; ");
  expect(deferred).not.toHaveBeenCalled();
  const result = await events.POST(
    new Request(USAGE_URLS.events, {
      method: "POST",
      headers: { ...headers, cookie },
      body: '{"protocol":1,"event":"page_view","page":"calculator_build"}',
    }),
  );
  expect(result.headers.getSetCookie()).toHaveLength(1);
  expect(deferred).toHaveBeenCalledExactlyOnceWith(expect.any(Function));
});
