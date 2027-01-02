import { afterEach, expect, test, vi } from "vitest";
import { openCookieChoices, usageReady } from "@/lib/usage/ready";

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.policyengineUsage;
  delete window.policyengineUsagePending;
});

test("keeps only the latest pathname and surface without search or hash", () => {
  usageReady("article");
  history.replaceState(null, "", "/uk/team?secret#secret");
  usageReady("page");
  openCookieChoices();
  expect(window.policyengineUsagePending).toEqual({
    surface: "page",
    pathname: "/uk/team",
  });
});

test("forwards directly once installed", () => {
  const api = { ready: vi.fn(), openChoices: vi.fn() };
  window.policyengineUsage = api;
  usageReady("screen");
  openCookieChoices();
  expect(api.ready).toHaveBeenCalledWith("screen");
  expect(api.openChoices).toHaveBeenCalledTimes(1);
  expect(window.policyengineUsagePending).toBeUndefined();
});

test("both calls are safe during server rendering", () => {
  vi.stubGlobal("window", undefined);
  expect(() => usageReady("page")).not.toThrow();
  expect(openCookieChoices).not.toThrow();
});
