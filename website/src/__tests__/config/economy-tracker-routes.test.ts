// @vitest-environment node
import { describe, expect, test } from "vitest";

import { resolveRoute } from "../helpers/resolveRoute";

const CHILD = "https://country-diagnostic.vercel.app";

// Pages, data files and the script, style and font bundles keep their path,
// and none is redirected: readers stay on policyengine.org.
describe("economy tracker routes", () => {
  test.each([
    "/economy-tracker/uk",
    "/economy-tracker/us",
    "/economy-tracker/uk/data/manifest.json",
    "/economy-tracker/us/data/all-data.xlsx",
    "/_zones/country-diagnostic/_next/static/immutable/chunks/app.js",
    "/_zones/country-diagnostic/_next/static/immutable/chunks/app.css",
    "/_zones/country-diagnostic/_next/static/immutable/media/inter.woff2",
  ])(
    "given %s then reach the tracker's deployment at the same path with no redirect",
    async (path) => {
      const resolved = await resolveRoute(path);
      expect(resolved.hops).toEqual([]);
      expect(resolved.upstream?.toString()).toBe(`${CHILD}${path}`);
    },
  );

  test.each(["/economy-tracker/uk", "/economy-tracker/us"])(
    "given %s/ then drop the trailing slash and stay on the site",
    async (path) => {
      const resolved = await resolveRoute(`${path}/`);
      expect(resolved.hops).toEqual([path]);
      expect(resolved.upstream?.toString()).toBe(`${CHILD}${path}`);
    },
  );

  test("given a tab in the address then keep the query", async () => {
    const resolved = await resolveRoute("/economy-tracker/uk?tab=prices");
    expect(resolved.hops).toEqual([]);
    expect(resolved.upstream?.toString()).toBe(
      `${CHILD}/economy-tracker/uk?tab=prices`,
    );
  });

  // vercel.json's /:countryId/:appSlug/icon.svg rule also matches these, so
  // the site answers with its own favicon, which is the tracker's icon too.
  test.each(["/economy-tracker/uk/icon.svg", "/economy-tracker/us/icon.svg"])(
    "given %s then serve the site's favicon",
    async (path) => {
      const resolved = await resolveRoute(path);
      expect(resolved.hops).toEqual([]);
      expect(resolved.upstream?.host).not.toBe(new URL(CHILD).host);
      expect(resolved.upstream?.pathname).toBe("/favicon.svg");
    },
  );
});
