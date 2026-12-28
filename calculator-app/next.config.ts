import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";
import { countryIds } from "../app/src/libs/countries";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** The first of the given build-time environment variables that is set. */
function envValue(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value) {
      return value;
    }
  }
  return "";
}

/** The countries the app serves, as a pattern for a redirect's source. */
const COUNTRY = `:countryId(${countryIds.join("|")})`;

/** An app v2 report ID: a user-report association saved in the browser. */
const APP_V2_REPORT_ID = ":userReportId(sur-[^/]+)";

/**
 * Every app v2 address, and the app v3 pages that only redirected in the
 * browser, sent to the app v3 page that replaces it. Next.js applies these
 * before it looks for a page. App v2's pages are gone, so an address these
 * sources don't match, such as one with a percent-encoded country
 * (`/%75s/reports`), is not found. Next.js keeps the query string.
 * Permanent (308) unless a later app v3 page may take the address:
 * a browser remembers a permanent redirect. A task that gives one of these
 * addresses a page deletes its entry here.
 */
const APP_V2_REDIRECTS = [
  // App v2's saved lists: the tab "Your library" of Reforms.
  ...["reports", "policies", "simulations", "library"].map((list) => ({
    source: `/${COUNTRY}/${list}`,
    destination: "/:countryId/reforms?filter=yours",
    permanent: true,
  })),
  // App v2's builders, and its Home launcher: Build.
  ...[
    "reports/create",
    "policies/create",
    "simulations/create",
    "households/create",
    "home",
  ].map((page) => ({
    source: `/${COUNTRY}/${page}`,
    destination: "/:countryId/build",
    permanent: true,
  })),
  // Temporary: F2 · 3 gives /households to app v3.
  {
    source: `/${COUNTRY}/households`,
    destination: "/:countryId/build",
    permanent: false,
  },
  // The bill tracker merged into Reforms; a query such as ?bill=… stays.
  {
    source: `/${COUNTRY}/tracker`,
    destination: "/:countryId/reforms",
    permanent: true,
  },
  // A link to an app v2 report keeps its ID, and app v3's report page says
  // it is an old link that no longer opens. With any other ID, such as an
  // API v1 report number, it opens Build: no base report's ID reaches a
  // report address.
  {
    source: `/${COUNTRY}/report-output/${APP_V2_REPORT_ID}/:tab*`,
    destination: "/:countryId/report/:userReportId",
    permanent: true,
  },
  {
    source: `/${COUNTRY}/reports/create/${APP_V2_REPORT_ID}`,
    destination: "/:countryId/report/:userReportId",
    permanent: true,
  },
  {
    source: `/${COUNTRY}/report-output/:rest*`,
    destination: "/:countryId/build",
    permanent: true,
  },
  {
    source: `/${COUNTRY}/reports/create/:rest*`,
    destination: "/:countryId/build",
    permanent: true,
  },
  // Temporary: the paused Ask page, or a page for the country alone, may
  // come back.
  {
    source: `/${COUNTRY}/ask`,
    destination: "/:countryId/build",
    permanent: false,
  },
  // With the Explore flag on, the US alone opens Explore. It goes before
  // the entry for every country, since the first match answers.
  ...(process.env.NEXT_PUBLIC_EXPLORE === "true"
    ? [{ source: "/us", destination: "/us/explore", permanent: false }]
    : []),
  {
    source: `/${COUNTRY}`,
    destination: "/:countryId/build",
    permanent: false,
  },
];

/**
 * A published report's page has one address, on policyengine.org, which
 * passes it on to this app (the website's `middleware`). A request that came
 * to this app's own host goes there. Requests through the website, previews
 * and copies on a developer's computer have other hosts.
 */
const PUBLISHED_REPORT_REDIRECT = {
  source: `/${COUNTRY}/research/:slug`,
  has: [
    {
      type: "header" as const,
      key: "x-forwarded-host",
      value: "app\\.policyengine\\.org",
    },
  ],
  destination: "https://www.policyengine.org/:countryId/research/:slug",
  permanent: true,
};

const nextConfig: NextConfig = {
  // Workspace packages that ship TypeScript source rather than a build.
  transpilePackages: ["@policyengine/public-api-forwarding"],

  // The script and style files are served under this path, which the website
  // passes on to this app (`appZoneAssetRoutes`), so that a published
  // report's page finds them on policyengine.org too.
  assetPrefix: "/_zones/policyengine-app",

  async redirects() {
    return [...APP_V2_REDIRECTS, PUBLISHED_REPORT_REDIRECT];
  },

  // The repository's folder, where the packages are installed: Vercel puts in
  // each function only the files that Next.js finds from here.
  outputFileTracingRoot: path.resolve(__dirname, ".."),
  // Chromium's own files, which its package opens by name, so Next.js can't
  // find them. Only the function that takes charts' pictures gets them. The
  // key is a pattern, matched anywhere in a route's path.
  outputFileTracingIncludes: {
    "/chart-picture/**": ["../node_modules/@sparticuz/chromium/bin/*"],
  },

  // Compile TypeScript files from ../app/src/ (the shared Vite codebase)
  experimental: {
    externalDir: true,
  },

  webpack: (config, { dev, webpack }) => {
    // Polyfill import.meta.env for shared code written for Vite.
    // These are replaced at build time — no runtime cost.
    config.plugins.push(
      new webpack.DefinePlugin({
        "import.meta.env.DEV": JSON.stringify(dev),
        "import.meta.env.PROD": JSON.stringify(!dev),
        "import.meta.env.BASE_URL": JSON.stringify("/"),
        "import.meta.env.MODE": JSON.stringify(
          dev ? "development" : "production",
        ),
        "import.meta.env.SSR": "false",
        "import.meta.env.VITE_WEBSITE_URL": JSON.stringify(
          process.env.NEXT_PUBLIC_WEBSITE_URL || "",
        ),
        "import.meta.env.VITE_CALCULATOR_URL": JSON.stringify(
          process.env.NEXT_PUBLIC_CALCULATOR_URL || "",
        ),
        // Sign-in. Shared code reads the VITE_* names; either spelling may
        // be set on the deployment. The browser reaches the Public API
        // through the calculator's own route, so no Public API address is
        // built in.
        "import.meta.env.VITE_AUTH_ENABLED": JSON.stringify(
          envValue("NEXT_PUBLIC_AUTH_ENABLED", "VITE_AUTH_ENABLED"),
        ),
        "import.meta.env.VITE_AUTH0_DOMAIN": JSON.stringify(
          envValue("NEXT_PUBLIC_AUTH0_DOMAIN", "VITE_AUTH0_DOMAIN"),
        ),
        "import.meta.env.VITE_AUTH0_CLIENT_ID": JSON.stringify(
          envValue("NEXT_PUBLIC_AUTH0_CLIENT_ID", "VITE_AUTH0_CLIENT_ID"),
        ),
        "import.meta.env.VITE_AUTH0_AUDIENCE": JSON.stringify(
          envValue("NEXT_PUBLIC_AUTH0_AUDIENCE", "VITE_AUTH0_AUDIENCE"),
        ),
      }),
    );

    // Resolve @/* imports to ../app/src/*
    config.resolve.modules = [
      path.resolve(__dirname, "../app/src"),
      "node_modules",
      ...(config.resolve.modules || []),
    ];

    return config;
  },
};

export default nextConfig;
