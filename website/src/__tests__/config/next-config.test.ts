import { describe, expect, test } from "vitest";

import nextConfig from "../../../next.config";
import { appZoneApiRewrites, appZoneRewrites } from "@/data/appZoneRoutes";
import { ALLOWED_WIDTHS } from "../../components/ui/OptimisedImage";
import { REDIRECTED_RESEARCH_SLUGS } from "../../../../app/src/data/posts/postSlugs";

const tealSquareLogoPath = "/assets/logos/policyengine/teal-square.png";

const expectedPolicyEngineIconRewrites = [
  { source: "/favicon.ico", destination: tealSquareLogoPath },
  { source: "/apple-touch-icon.png", destination: tealSquareLogoPath },
  { source: "/logo192.png", destination: tealSquareLogoPath },
  { source: "/logo512.png", destination: tealSquareLogoPath },
  { source: "/policyengine-logo.png", destination: tealSquareLogoPath },
  { source: "/icon.svg", destination: "/favicon.svg" },
  { source: "/policyengine-favicon.svg", destination: "/favicon.svg" },
  {
    source: "/:countryId/:appSlug/favicon.ico",
    destination: tealSquareLogoPath,
  },
  {
    source: "/:countryId/:appSlug/apple-touch-icon.png",
    destination: tealSquareLogoPath,
  },
  {
    source: "/:countryId/:appSlug/logo192.png",
    destination: tealSquareLogoPath,
  },
  {
    source: "/:countryId/:appSlug/logo512.png",
    destination: tealSquareLogoPath,
  },
  {
    source: "/:countryId/:appSlug/policyengine-logo.png",
    destination: tealSquareLogoPath,
  },
  { source: "/:countryId/:appSlug/favicon.svg", destination: "/favicon.svg" },
  { source: "/:countryId/:appSlug/icon.svg", destination: "/favicon.svg" },
  {
    source: "/:countryId/:appSlug/policyengine-favicon.svg",
    destination: "/favicon.svg",
  },
] as const;

async function getBeforeFileRewrites() {
  if (!nextConfig.rewrites) {
    throw new Error("Expected Next config to define rewrites.");
  }

  const rewrites = await nextConfig.rewrites();
  if (Array.isArray(rewrites) || !("beforeFiles" in rewrites)) {
    throw new Error("Expected rewrites to define beforeFiles.");
  }

  return rewrites.beforeFiles ?? [];
}

async function getRedirects() {
  if (!nextConfig.redirects) {
    throw new Error("Expected Next config to define redirects.");
  }

  return nextConfig.redirects();
}

describe("nextConfig rewrites", () => {
  test("serves PolicyEngine icon fallbacks before app-zone proxies", async () => {
    const beforeFiles = await getBeforeFileRewrites();

    expect(
      beforeFiles.slice(0, expectedPolicyEngineIconRewrites.length),
    ).toEqual(expectedPolicyEngineIconRewrites);

    expect(
      beforeFiles.findIndex(
        (rewrite) => rewrite.source === "/us/tanf-calculator",
      ),
    ).toBeGreaterThan(expectedPolicyEngineIconRewrites.length - 1);
  });

  // A published report's page is drawn by the app, but its browser is on
  // policyengine.org. Each of these paths answers only GET there, which
  // app/src/tests/unit/libs/publicApiRoute/allowList.test.ts checks.
  test("passes a published report's reads to the app, and no other request", async () => {
    const app = "https://app.policyengine.org";
    const reads = [
      "/api/policyengine/v2/:resource(policies|dynamics|households|reports|household-run-calculations)/:id",
      "/api/policyengine/v2/model-catalog",
      "/api/policyengine/v2/model-catalog/:part(parameters|variables|dynamic-parameters)",
      // The picture on its card, on the research page, and on its page.
      "/api/policyengine/v2/published-reports/:id/image",
    ];

    expect(appZoneApiRewrites).toEqual([
      {
        source: reads[0],
        destination: `${app}/api/policyengine/v2/:resource/:id`,
      },
      { source: reads[1], destination: `${app}${reads[1]}` },
      {
        source: reads[2],
        destination: `${app}/api/policyengine/v2/model-catalog/:part`,
      },
      { source: reads[3], destination: `${app}${reads[3]}` },
    ]);
    const beforeFiles = await getBeforeFileRewrites();
    expect(
      beforeFiles
        .map((rewrite) => rewrite.source)
        .filter((source) => source.startsWith("/api/")),
    ).toEqual(reads);
    // The sitemap lists the sources of appZoneRewrites as pages.
    expect(
      appZoneRewrites.filter((rewrite) => rewrite.source.startsWith("/api/")),
    ).toEqual([]);
  });

  test("passes the app's script and style files to the app", async () => {
    const beforeFiles = await getBeforeFileRewrites();

    expect(beforeFiles).toContainEqual({
      source: "/_zones/policyengine-app/:path*",
      destination:
        "https://app.policyengine.org/_zones/policyengine-app/:path*",
    });
  });
});

describe("nextConfig images", () => {
  // Vercel's optimiser only serves widths in imageSizes ∪ deviceSizes; any
  // width OptimisedImage can emit but the config doesn't allow becomes a 400
  // (broken image) in production — e.g. the w=512 2x variant of the 250px
  // team headshots before this config existed.
  test("allows every width OptimisedImage can request", () => {
    const { imageSizes, deviceSizes } = nextConfig.images ?? {};
    const allowed = new Set([...(imageSizes ?? []), ...(deviceSizes ?? [])]);

    for (const width of ALLOWED_WIDTHS) {
      expect(allowed).toContain(width);
    }
  });

  test("keeps imageSizes below the smallest deviceSize, as Next requires", () => {
    const { imageSizes, deviceSizes } = nextConfig.images ?? {};

    expect(imageSizes?.length).toBeGreaterThan(0);
    expect(deviceSizes?.length).toBeGreaterThan(0);

    const smallestDeviceSize = Math.min(...(deviceSizes ?? []));
    for (const size of imageSizes ?? []) {
      expect(size).toBeLessThan(smallestDeviceSize);
    }
  });
});

describe("nextConfig redirects", () => {
  test("redirects the bare /donate path to the US donate page", async () => {
    const redirects = await getRedirects();

    expect(redirects).toContainEqual({
      source: "/donate",
      destination: "/us/donate",
      permanent: false,
    });
  });

  test("redirects the bare /policybench vanity path to policybench.org", async () => {
    const redirects = await getRedirects();

    expect(redirects).toContainEqual({
      source: "/policybench",
      destination: "https://policybench.org",
      permanent: false,
    });
  });

  test("redirects the country-prefixed /policybench vanity path to policybench.org", async () => {
    const redirects = await getRedirects();

    expect(redirects).toContainEqual({
      source: "/:countryId/policybench",
      destination: "https://policybench.org",
      permanent: false,
    });
  });

  test("sends the legacy /methodology path to the model docs, which are proxied", async () => {
    const redirects = await getRedirects();
    expect(redirects).toContainEqual({
      source: "/:countryId/methodology",
      destination: "/:countryId/model",
      permanent: true,
    });

    const rewrites = await nextConfig.rewrites!();
    if (Array.isArray(rewrites)) {
      throw new Error("Expected rewrites to be grouped by phase.");
    }
    const sources = [
      ...(rewrites.beforeFiles ?? []),
      ...(rewrites.afterFiles ?? []),
      ...(rewrites.fallback ?? []),
    ].map((rewrite) => rewrite.source);
    expect(sources).toContain("/:countryId/model");
  });

  test("sends the Scottish Budget 2027-28 research card's address to the dashboard's zone", async () => {
    const redirects = await getRedirects();
    expect(redirects).toContainEqual({
      source: "/uk/scottish-budget-2027-28",
      destination: "/uk/budgets/scottish-2027-28",
      permanent: false,
    });
  });

  test("sends /uk/budgets/autumn-2026 to the Autumn Budget 2026 dashboard, which is proxied", async () => {
    const redirects = await getRedirects();
    expect(redirects).toContainEqual({
      source: "/uk/budgets/autumn-2026",
      destination: "/uk/autumn-budget-2026",
      permanent: false,
    });
    expect(redirects).toContainEqual({
      source: "/uk/budgets/autumn-2026/:path*",
      destination: "/uk/autumn-budget-2026/:path*",
      permanent: false,
    });

    const rewrites = await nextConfig.rewrites!();
    if (Array.isArray(rewrites)) {
      throw new Error("Expected rewrites to be grouped by phase.");
    }
    const sources = [
      ...(rewrites.beforeFiles ?? []),
      ...(rewrites.afterFiles ?? []),
      ...(rewrites.fallback ?? []),
    ].map((rewrite) => rewrite.source);
    expect(sources).toContain("/uk/autumn-budget-2026");
    expect(sources).toContain("/uk/autumn-budget-2026/:path*");
  });

  test("proxies /uk/milburn-review to the Milburn review dashboard, under the same path", async () => {
    const rewrites = await nextConfig.rewrites!();
    if (Array.isArray(rewrites)) {
      throw new Error("Expected rewrites to be grouped by phase.");
    }
    const zone = (rewrites.beforeFiles ?? []).filter((rewrite) =>
      rewrite.source.startsWith("/uk/milburn-review"),
    );
    expect(zone.map((rewrite) => rewrite.source)).toEqual([
      "/uk/milburn-review",
      "/uk/milburn-review/:path*",
    ]);
    for (const rewrite of zone) {
      expect(new URL(rewrite.destination).pathname).toMatch(
        /^\/uk\/milburn-review(\/:path\*)?$/,
      );
    }
  });

  test("proxies /uk/budgets/scottish-2027-28 to the Scottish Budget 2027-28 dashboard, under the same path", async () => {
    // The dashboard serves its pages and assets under its base path, so the
    // public path and the proxied path must match.
    const source = "/uk/budgets/scottish-2027-28";
    const destination = `https://uk-scottish-budget-2027-28.vercel.app${source}`;
    const zone = (await getBeforeFileRewrites()).filter((rewrite) =>
      rewrite.source.startsWith(source),
    );
    expect(zone).toEqual([
      { source, destination },
      { source: `${source}/:path*`, destination: `${destination}/:path*` },
    ]);
  });
});

describe("OBBBA household explorer routes", () => {
  const ORIGIN = "https://obbba-household-by-household.vercel.app";

  test("proxies the /us/obbba-households slug path-mounted to the child", async () => {
    const beforeFiles = await getBeforeFileRewrites();

    expect(beforeFiles).toContainEqual({
      source: "/us/obbba-households",
      destination: `${ORIGIN}/us/obbba-households`,
    });
    expect(beforeFiles).toContainEqual({
      source: "/us/obbba-households/:path*",
      destination: `${ORIGIN}/us/obbba-households/:path*`,
    });
  });

  test("proxies every OBBBA slug to the same path on the child", async () => {
    // The child is a SvelteKit app built for one base path; it only works
    // when the public path and the proxied path match.
    const beforeFiles = await getBeforeFileRewrites();
    const obbba = beforeFiles.filter((rewrite) =>
      rewrite.destination.startsWith(ORIGIN),
    );

    expect(obbba.length).toBeGreaterThan(0);
    for (const rewrite of obbba) {
      expect(rewrite.destination).toBe(`${ORIGIN}${rewrite.source}`);
    }
  });

  test("no longer proxies any old OBBBA slug", async () => {
    // The old slugs redirect (below); Next evaluates redirects before
    // beforeFiles rewrites, so a leftover proxy would be dead config.
    const beforeFiles = await getBeforeFileRewrites();

    expect(
      beforeFiles.filter((rewrite) =>
        /^\/us\/(obbba-household-|obbba-scatter|obba-household-|ob3-households)/.test(
          rewrite.source,
        ),
      ),
    ).toEqual([]);
  });

  test.each([
    "/us/obbba-household-explorer",
    "/us/obbba-household-by-household",
    "/us/obbba-scatter",
    "/us/obba-household-explorer",
  ])("308s %s and its subpaths to /us/obbba-households", async (source) => {
    const redirects = await getRedirects();

    expect(redirects).toContainEqual({
      source,
      destination: "/us/obbba-households",
      permanent: true,
    });
    expect(redirects).toContainEqual({
      source: `${source}/:path*`,
      destination: "/us/obbba-households/:path*",
      permanent: true,
    });
  });

  test.each([
    "/us/research/obbba-household-explorer",
    "/us/research/obbba-household-by-household",
  ])("308s the mis-prefixed link %s to the explorer", async (source) => {
    const redirects = await getRedirects();

    expect(redirects).toContainEqual({
      source,
      destination: "/us/obbba-households",
      permanent: true,
    });
  });

  test("308s the SALT and AMT calculator's old address to the page", async () => {
    const beforeFiles = await getBeforeFileRewrites();

    expect(await getRedirects()).toContainEqual({
      source: "/us/salt-amt-calculator",
      destination: "/us/salternative",
      permanent: true,
    });
    expect(beforeFiles.map((rewrite) => rewrite.source)).toContain(
      "/us/salternative",
    );
  });

  test("keeps the ob3-households vanity alias temporary", async () => {
    const redirects = await getRedirects();

    expect(redirects).toContainEqual({
      source: "/us/ob3-households",
      destination: "/us/obbba-households",
      permanent: false,
    });
    expect(redirects).toContainEqual({
      source: "/us/ob3-households/:path*",
      destination: "/us/obbba-households/:path*",
      permanent: false,
    });
  });

  test("never redirects away from /us/obbba-households", async () => {
    const redirects = await getRedirects();

    expect(
      redirects.filter(
        (redirect) =>
          redirect.source === "/us/obbba-households" ||
          redirect.source.startsWith("/us/obbba-households/"),
      ),
    ).toEqual([]);
  });

  test("only redirects old OBBBA slugs to a path that is proxied", async () => {
    const beforeFiles = await getBeforeFileRewrites();
    const redirects = await getRedirects();
    const proxied = new Set(beforeFiles.map((rewrite) => rewrite.source));
    const obbbaRedirects = redirects.filter((redirect) =>
      redirect.destination.startsWith("/us/obbba-household"),
    );

    expect(obbbaRedirects.length).toBeGreaterThan(0);
    for (const redirect of obbbaRedirects) {
      expect(proxied).toContain(redirect.destination);
    }
  });
});

describe("research addresses that the settings redirect", () => {
  test("lists each one where app v3's authors can't publish a report", async () => {
    const redirects = await getRedirects();

    const redirectedNames = redirects.flatMap(({ source }) => {
      const match = /^\/[a-z]+\/research\/([a-z0-9-]+)$/.exec(source);
      return match ? [match[1]] : [];
    });

    expect([...new Set(redirectedNames)].sort()).toEqual(
      [...REDIRECTED_RESEARCH_SLUGS].sort(),
    );
  });

  // lib/publishedReports.ts leaves out only a US report at one of these names.
  test("redirects each one only under /us/", async () => {
    const redirects = await getRedirects();

    const redirectedCountries = redirects.flatMap(({ source }) => {
      const match = /^\/([a-z]+)\/research\/[a-z0-9-]+$/.exec(source);
      return match ? [match[1]] : [];
    });

    expect([...new Set(redirectedCountries)]).toEqual(["us"]);
  });
});
