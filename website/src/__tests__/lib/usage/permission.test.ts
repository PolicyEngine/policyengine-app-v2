// @vitest-environment-options {"url":"https://www.policyengine.org/us"}
import { afterEach, expect, test, vi } from "vitest";
import { CHOICE_COOKIE, OLD_COOKIES, PURPOSE } from "@/lib/usage/contract";
import {
  clearChoice,
  clearLegacyCookies,
  currentPermission,
  saveChoice,
} from "@/lib/usage/permission";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  clearChoice();
});

test("expires legacy names in both scopes without reading cookies", () => {
  const get = vi.spyOn(document, "cookie", "get");
  const set = vi.spyOn(document, "cookie", "set");
  clearLegacyCookies();
  expect(get).not.toHaveBeenCalled();
  expect(set.mock.calls.flat()).toEqual(
    OLD_COOKIES.flatMap((name) => [
      `${name}=; Max-Age=0; Path=/`,
      `${name}=; Max-Age=0; Path=/; Domain=policyengine.org`,
    ]),
  );
});

test("shares a secure choice through the last UTC second without renewal", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2031-08-31T10:00:00Z"));
  const set = vi.spyOn(document, "cookie", "set");
  saveChoice("yes");
  expect(set).toHaveBeenCalledWith(
    `${CHOICE_COOKIE}=${PURPOSE}.yes.2032-02-29; Domain=policyengine.org; Path=/; Secure; SameSite=Lax; Expires=Sun, 29 Feb 2032 23:59:59 GMT`,
  );
  vi.setSystemTime(new Date("2032-02-29T23:59:58Z"));
  expect(currentPermission()).toBe("yes");
  expect(set).toHaveBeenCalledTimes(1);
  vi.setSystemTime(new Date("2032-03-01"));
  expect(currentPermission()).toBe("ask");
});

test("unavailable storage never grants permission or throws", () => {
  function denied(): never {
    throw new Error("blocked");
  }
  vi.spyOn(document, "cookie", "get").mockImplementation(denied);
  vi.spyOn(document, "cookie", "set").mockImplementation(denied);
  saveChoice("yes");
  expect(currentPermission()).toBe("ask");
});
