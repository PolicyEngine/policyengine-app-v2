// @vitest-environment node
import { describe, expect, test } from "vitest";

import { resolveRoute } from "../helpers/resolveRoute";

const CHILD = "https://country-diagnostic.vercel.app";

// Pages, data files, the icon and the script bundles all keep their path.
describe("economy tracker routes", () => {
  test.each([
    "/economy-tracker/uk",
    "/economy-tracker/us",
    "/economy-tracker/uk/data/manifest.json",
    "/economy-tracker/us/data/all-data.xlsx",
    "/_zones/country-diagnostic/_next/static/chunks/app.js",
  ])(
    "given %s then reach the tracker's deployment at the same path",
    async (path) => {
      const resolved = await resolveRoute(path);
      expect(resolved.upstream?.toString()).toBe(`${CHILD}${path}`);
    },
  );

  test("given a tab in the address then keep the query", async () => {
    const resolved = await resolveRoute("/economy-tracker/uk?tab=prices");
    expect(resolved.upstream?.toString()).toBe(
      `${CHILD}/economy-tracker/uk?tab=prices`,
    );
  });
});
