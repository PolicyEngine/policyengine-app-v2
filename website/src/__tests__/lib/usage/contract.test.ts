import { expect, test, vi } from "vitest";
import * as usage from "../../../lib/usage/contract";

const www = "https://www.policyengine.org";
const app = "https://app.policyengine.org";
const policy = { protocol: 1, purpose: 2, enabled: true };
const event = { protocol: 1, event: "page_view", page: "website_home" };
const request = { protocol: 1, purpose: 1, choice: "yes" };
const yes = { purpose: 1, answer: "yes", lastDay: "2027-07-02" } as const;
const no = { ...yes, answer: "no" } as const;

test("pins versions, absolute endpoints, limits and cookie names", () => {
  expect(usage.PROTOCOL).toBe(1);
  expect(usage.PURPOSE).toBe(1);
  expect(usage.USAGE_ORIGIN).toBe(www);
  expect(usage.USAGE_URLS).toEqual({
    script: www + "/usage/v1.js",
    policy: www + "/api/usage/policy",
    choice: www + "/api/usage/choice",
    events: www + "/api/usage/events",
  });
  expect(usage.MAX_BODY_BYTES).toBe(256);
  expect(usage.VISIT_IDLE_SECONDS).toBe(1800);
  expect(usage.CHOICE_COOKIE).toBe("pe_usage_choice");
  expect(usage.VISITOR_COOKIE).toBe("__Secure-pe_usage_id");
  expect(usage.VISIT_COOKIE).toBe("__Secure-pe_usage_visit");
  expect(usage.SERVER_COOKIE_PATH).toBe("/api/usage");
  expect(usage.OLD_COOKIES).toEqual([
    "_ga",
    "_ga_2YHG89FY0N",
    "_ga_91M4529HE7",
  ]);
});

test("allows only the two exact HTTPS origins", () => {
  expect(usage.ALLOWED_ORIGINS).toEqual([www, app]);
  for (const origin of [www, app]) {
    expect(usage.isAllowedOrigin(origin)).toBe(true);
  }
  for (const origin of [
    www + ".example",
    "https://x.policyengine.org",
    "http://www.policyengine.org",
    "https://WWW.policyengine.org",
    www + ":443",
    app + "/",
    "null",
    null,
    [www],
  ]) {
    expect(usage.isAllowedOrigin(origin)).toBe(false);
  }
});

test("accepts a new purpose but requires an exact policy", () => {
  expect(usage.parsePolicy(policy)).toEqual(policy);
  const disabled = { protocol: 1, purpose: 1, enabled: false };
  expect(usage.parsePolicy(disabled)).toEqual(disabled);
  for (const value of [
    null,
    [policy],
    JSON.stringify(policy),
    { ...policy, protocol: 2 },
    { ...policy, enabled: 1 },
    { ...policy, more: true },
    { ...policy, ["__proto__"]: {} },
    { protocol: 1, enabled: true },
    ...[0, -1, 1.5, Infinity, "1"].map((purpose) => ({ ...policy, purpose })),
  ]) {
    expect(usage.parsePolicy(value)).toBeNull();
  }
});

test("accepts canonical events and both current choices", () => {
  expect(usage.parseEvent(JSON.stringify(event))).toEqual(event);
  for (const choice of ["yes", "no"]) {
    const body = { ...request, choice };
    expect(usage.parseChoiceRequest(JSON.stringify(body))).toEqual(body);
  }
});

for (const [name, parse, body] of [
  ["event", usage.parseEvent, event],
  ["choice", usage.parseChoiceRequest, request],
] as const) {
  const raw = JSON.stringify(body);
  test(name + " rejects malformed, ambiguous and noncanonical requests", () => {
    for (const text of [
      "{",
      "null",
      "true",
      JSON.stringify([body]),
      JSON.stringify({ ...body, protocol: 2 }),
      JSON.stringify({ ...body, protocol: "1" }),
      JSON.stringify({ ...body, protocol: undefined }),
      JSON.stringify({ ...body, extra: true }),
      JSON.stringify({ ...body, ["__proto__"]: null }),
      '{"protocol":1,' + raw.slice(1),
      '{"proto\\u0063ol":2,' + raw.slice(1),
      " " + raw,
      JSON.stringify(Object.fromEntries(Object.entries(body).reverse())),
    ]) {
      expect(parse(text), text).toBeNull();
    }
  });

  test(name + " rejects padded or unknown bodies at 256 and 257 bytes", () => {
    // No canonical request fills the entire budget.
    const exact = raw.padEnd(256);
    const over = JSON.stringify({ ...body, extra: "é" }).padEnd(256);
    expect(new TextEncoder().encode(exact)).toHaveLength(256);
    expect(new TextEncoder().encode(over)).toHaveLength(257);
    expect(parse(exact)).toBeNull();
    expect(parse(over)).toBeNull();
  });
}

test("rejects unknown names, wrong types and other purposes", () => {
  for (const change of [
    { event: "click" },
    { page: "account" },
    { page: ["about"] },
    { page: undefined },
  ]) {
    expect(
      usage.parseEvent(JSON.stringify({ ...event, ...change })),
    ).toBeNull();
  }
  for (const change of [{ choice: true }, { choice: "ask" }, { purpose: 2 }]) {
    const text = JSON.stringify({ ...request, ...change });
    expect(usage.parseChoiceRequest(text)).toBeNull();
  }
});

test("stored answers round trip only with real UTC days", () => {
  expect(usage.formatChoice(yes)).toBe("1.yes.2027-07-02");
  for (const choice of [
    yes,
    no,
    { ...no, purpose: 2, lastDay: "2028-02-29" },
  ]) {
    expect(usage.parseChoice(usage.formatChoice(choice))).toEqual(choice);
  }
  for (const value of [
    "01.yes.2027-07-02",
    "0.no.2027-07-02",
    "1.ask.2027-07-02",
    "1.no.2027-02-29",
    "1.yes.2027-04-31",
    "1.yes.2027-13-01",
    "1.no.2027-7-2",
    "1.yes.2027-07-02.extra",
  ]) {
    expect(usage.parseChoice(value)).toBeNull();
  }
});

test.each([
  ["2026-08-31", "2027-02-28"],
  ["2027-08-31", "2028-02-29"],
  ["2028-02-29", "2028-08-29"],
  ["2027-03-31", "2027-09-30"],
  ["2027-01-02T23:30:00-03:00", "2027-07-03"],
])("six UTC months from %s end on %s", (start, end) => {
  // Far from UTC, a local day would give another answer.
  for (const zone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
    vi.stubEnv("TZ", zone);
    expect(usage.lastDayOf(new Date(start)), zone).toBe(end);
  }
  vi.unstubAllEnvs();
});

test("reads one exact cookie, preserving equals and refusing duplicates", () => {
  expect(usage.readCookie("ab=x; a=y=z; b=w", "a")).toBe("y=z");
  expect(usage.readCookie("ab=x", "a")).toBeNull();
  expect(usage.readCookie("a=x; a=x", "a")).toBeNull();
  expect(usage.readCookie("a=; b=y; a=z", "a")).toBeNull();
  expect(usage.readCookie("b=w;\ta = x ", "a")).toBe("x");
  expect(usage.readCookie("\u00a0a=x", "a")).toBeNull();
});

test.each([
  [yes, 1, "2027-07-02", true, "no"],
  [null, 1, "2027-07-02", true, "no"],
  [null, 1, "2027-07-02", false, "ask"],
  [yes, 1, "2027-07-02", false, "yes"],
  [yes, 1, "2027-07-03", false, "ask"],
  [no, 1, "2027-07-03", false, "ask"],
  [no, 2, "2027-07-02", false, "no"],
  [no, 1, "2027-07-01", false, "no"],
  [yes, 2, "2027-07-01", false, "ask"],
  [{ ...yes, lastDay: "2027-07-32" }, 1, "2027-07-01", false, "ask"],
] as const)(
  "choice %j, purpose %i, day %s, signal %s gives %s",
  (choice, purpose, today, privacySignal, expected) => {
    expect(usage.permission({ choice, purpose, today, privacySignal })).toBe(
      expected,
    );
  },
);
