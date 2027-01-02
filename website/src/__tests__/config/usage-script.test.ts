// @vitest-environment-options {"url":"https://app.policyengine.org/us/households/987654321?secret#secret","referrer":"https://secret.example/"}
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { afterEach, expect, test, vi } from "vitest";
import { PROTOCOL, PURPOSE, USAGE_URLS } from "@/lib/usage/contract";
import { clearChoice, saveChoice } from "@/lib/usage/permission";

afterEach(() => {
  vi.unstubAllGlobals();
  clearChoice();
  delete window.policyengineUsage;
});

test("Bun builds one small classic script that counts anonymously", async () => {
  execFileSync("bun", ["scripts/build-usage.mjs"]);
  expect(readdirSync("public/usage")).toEqual(["v1.js"]);
  const script = readFileSync("public/usage/v1.js", "utf8");
  expect(script.length).toBeGreaterThan(0);
  expect(gzipSync(script).length).toBeLessThanOrEqual(15000);
  expect(script).not.toMatch(/\bimport\b|sourceMappingURL|page\.tsx/);
  const request = vi.fn<typeof fetch>();
  request.mockResolvedValueOnce(
    Response.json({ protocol: PROTOCOL, purpose: PURPOSE, enabled: true }),
  );
  request.mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", request);
  document.title = "secret";
  document.body.textContent = "secret";
  saveChoice("yes");
  window.eval(script);
  window.policyengineUsage!.ready("screen");
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    USAGE_URLS.policy,
    USAGE_URLS.events,
  ]);
  expect(request.mock.calls[1][1]?.body).toBe(
    '{"protocol":1,"event":"page_view","page":"calculator_household"}',
  );
  expect(JSON.stringify(request.mock.calls)).not.toMatch(/secret|987654321/);
});
