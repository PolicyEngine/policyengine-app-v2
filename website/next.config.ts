import type { NextConfig } from "next";
import { appZoneApiRewrites, appZoneRewrites } from "./src/data/appZoneRoutes";
import { policyEngineIconRewrites } from "./src/data/policyEngineIconRewrites";

const nextConfig: NextConfig = {
  // Workspace packages that ship TypeScript source rather than a build.
  transpilePackages: ["@policyengine/public-api-forwarding"],

  // Vercel's image optimiser (/_vercel/image) only accepts widths from this
  // allowlist (imageSizes ∪ deviceSizes). For Next.js projects this config is
  // the source of truth — the `images` block in vercel.json is ignored — and
  // without it Next's defaults apply, which lack 512, so OptimisedImage's 2x
  // srcSet variant for width≤256 images (team headshots, supporter logos)
  // returned 400 on retina displays.
  // Must stay a superset of ALLOWED_WIDTHS in src/components/ui/OptimisedImage.tsx
  // (enforced by src/__tests__/config/next-config.test.ts).
  images: {
    imageSizes: [128, 256, 384, 512],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
  },

  async redirects() {
    return [
      // Root → /us (temporary — will be replaced with geolocation)
      {
        source: "/",
        destination: "/us",
        permanent: false,
      },
      // Bare /donate, as shared without a country, → the US donate page
      {
        source: "/donate",
        destination: "/us/donate",
        permanent: false,
      },
      // Claude-branded skills page → runtime-agnostic AI agents page
      {
        source: "/iariw-2026",
        destination: "/us/events/iariw-2026",
        permanent: false,
      },
      {
        source: "/:countryId/claude-plugin",
        destination: "/:countryId/ai-agents",
        permanent: true,
      },
      // Childcare cliff edge dashboard: taken down temporarily while its
      // costing is revised (uk-childcare-100k-threshold#8). Temporary so the
      // URL can come back unchanged.
      {
        source: "/uk/childcare-100k-threshold/:path*",
        destination: "/uk/research",
        permanent: false,
      },
      // Retired Citizens' Economic Council simulator, still embedded by
      // citizensecon.org.uk/policymodelling → main UK simulator
      {
        source: "/uk/cec",
        destination: "/uk",
        permanent: false,
      },
      // Legacy /blog → /research
      {
        source: "/:countryId/blog/:slug",
        destination: "/:countryId/research/:slug",
        permanent: true,
      },
      {
        source: "/:countryId/blog",
        destination: "/:countryId/research",
        permanent: true,
      },
      // Legacy /methodology → the model documentation
      {
        source: "/:countryId/methodology",
        destination: "/:countryId/model",
        permanent: true,
      },
      // OBBBA household explorer: every older slug, and the misspelled or
      // mis-prefixed links still published elsewhere, lands on
      // /us/obbba-households (suffix and query kept). These run before the
      // beforeFiles zone rewrites, so the old slugs are never proxied.
      ...[
        "/us/obbba-household-explorer",
        "/us/obbba-household-by-household",
        "/us/obbba-scatter",
        // POPVOX Foundation's OBBBA case notes link this typo.
        "/us/obba-household-explorer",
      ].flatMap((source) => [
        { source, destination: "/us/obbba-households", permanent: true },
        {
          source: `${source}/:path*`,
          destination: "/us/obbba-households/:path*",
          permanent: true,
        },
      ]),
      // OBBBA explorer slugs published under /research.
      {
        source: "/us/research/obbba-household-explorer",
        destination: "/us/obbba-households",
        permanent: true,
      },
      {
        source: "/us/research/obbba-household-by-household",
        destination: "/us/obbba-households",
        permanent: true,
      },
      // Vanity alias for the OB3 shorthand (temporary).
      {
        source: "/us/ob3-households",
        destination: "/us/obbba-households",
        permanent: false,
      },
      {
        source: "/us/ob3-households/:path*",
        destination: "/us/obbba-households/:path*",
        permanent: false,
      },
      {
        source: "/us/aca-reforms-calculator",
        destination: "/us/aca-calc",
        permanent: true,
      },
      {
        source: "/us/aca-reforms-calculator/:path*",
        destination: "/us/aca-calc/:path*",
        permanent: true,
      },
      // The calculator's repository name, which older links use.
      {
        source: "/us/salt-amt-calculator",
        destination: "/us/salternative",
        permanent: true,
      },
      {
        source: "/pe84",
        destination: "/us/pe84",
        permanent: true,
      },
      // The Autumn Budget 2026 dashboard's chosen address. The dashboard
      // serves /uk/autumn-budget-2026 until its basePath moves (dashboard
      // #212, after Budget day); then this pair is reversed.
      {
        source: "/uk/budgets/autumn-2026",
        destination: "/uk/autumn-budget-2026",
        permanent: false,
      },
      {
        source: "/uk/budgets/autumn-2026/:path*",
        destination: "/uk/autumn-budget-2026/:path*",
        permanent: false,
      },
      // Research cards link to /<country>/<slug>, and app slugs can't
      // contain "/", so the Scottish Budget 2027-28 card's address
      // forwards to the dashboard's zone at /uk/budgets/scottish-2027-28.
      {
        source: "/uk/scottish-budget-2027-28",
        destination: "/uk/budgets/scottish-2027-28",
        permanent: false,
      },
      // Vanity redirects to the standalone PolicyBench site (external).
      // policybench.org is country-agnostic, so both the bare and
      // country-prefixed paths land on its root.
      {
        source: "/policybench",
        destination: "https://policybench.org",
        permanent: false,
      },
      {
        source: "/:countryId/policybench",
        destination: "https://policybench.org",
        permanent: false,
      },
      {
        source: "/uk/ads-dashboard",
        destination: "/us/ads-dashboard",
        permanent: true,
      },
      {
        source: "/us/california-wealth-tax/embed",
        destination: "/us/california-wealth-tax",
        permanent: true,
      },
      {
        source: "/us/california-wealth-tax/embed/:path*",
        destination: "/us/california-wealth-tax/:path*",
        permanent: true,
      },
      // The CliffWatch zone is US-only, so UK slugs go to UK CliffWatch, ahead
      // of the rename below (one hop), suffix kept for the UK zone's og:image.
      // US share links minted when /uk/cliffwatch proxied the US tool carry
      // ?s=<state code> (UK CliffWatch never uses s), so they go to /us/.
      ...["/uk/cliffwatch", "/uk/cliff-watch"].flatMap((source) => [
        {
          source,
          has: [{ type: "query" as const, key: "s", value: "[A-Za-z]{2}" }],
          destination: "/us/cliffwatch",
          permanent: true,
        },
        { source, destination: "/uk/uk-cliff-watch", permanent: true },
        {
          source: `${source}/:path*`,
          destination: "/uk/uk-cliff-watch/:path*",
          permanent: true,
        },
      ]),
      // NZ CliffWatch lives under the canonical /cliffwatch/nz route, ahead
      // of the generic /:countryId/cliff-watch rename below (one hop).
      ...["/nz/cliffwatch", "/nz/cliff-watch"].flatMap((source) => [
        { source, destination: "/cliffwatch/nz", permanent: true },
        {
          source: `${source}/:path*`,
          destination: "/cliffwatch/nz/:path*",
          permanent: true,
        },
      ]),
      // CliffWatch renamed from cliff-watch → cliffwatch. The US zone is
      // built with basePath /us/cliff-watch, so its _next assets and /api
      // calls also arrive through this redirect.
      {
        source: "/:countryId/cliff-watch",
        destination: "/:countryId/cliffwatch",
        permanent: true,
      },
      {
        source: "/:countryId/cliff-watch/:path*",
        destination: "/:countryId/cliffwatch/:path*",
        permanent: true,
      },
      // Bill tracker renamed from state-legislative-tracker → bill-tracker
      // (it now covers federal bills too); /us/bill-tracker is canonical
      {
        source: "/:countryId/state-legislative-tracker",
        destination: "/:countryId/bill-tracker",
        permanent: true,
      },
      {
        source: "/:countryId/state-legislative-tracker/:path*",
        destination: "/:countryId/bill-tracker/:path*",
        permanent: true,
      },
    ];
  },

  async rewrites() {
    return {
      // beforeFiles: checked BEFORE filesystem routes (pages).
      // External Next.js apps that serve full pages must go here
      // so they take priority over the dynamic [slug] route.
      beforeFiles: [
        ...policyEngineIconRewrites,
        ...appZoneRewrites,
        ...appZoneApiRewrites,
        // PolicyEngine Belgium prototype (Vercel) — static demo over Microcosm-BE
        {
          source: "/be",
          destination: "https://policyengine-be-demo.vercel.app/",
        },
        {
          source: "/be/:path*",
          destination: "https://policyengine-be-demo.vercel.app/:path*",
        },
        // Household API docs (Vercel) — beforeFiles so it intercepts before Next.js trailing slash redirect
        {
          source: "/us/api",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/us/api/",
        },
        {
          source: "/us/api/:path*",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/us/api/:path*",
        },
        {
          source: "/uk/api",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/uk/api/",
        },
        {
          source: "/uk/api/:path*",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/uk/api/:path*",
        },
        // Python client docs — same household-api-docs deployment, served at top-level /us/python
        {
          source: "/us/python",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/us/python",
        },
        {
          source: "/us/python/:path*",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/us/python/:path*",
        },
        {
          source: "/uk/python",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/uk/python",
        },
        {
          source: "/uk/python/:path*",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/uk/python/:path*",
        },
        // Zone asset proxy — API docs uses assetPrefix: '/_zones/household-api-docs'
        {
          source: "/_zones/household-api-docs/:path*",
          destination:
            "https://household-api-docs-policy-engine.vercel.app/_zones/household-api-docs/:path*",
        },
      ],
      // afterFiles: checked after pages/public files but before dynamic routes.
      afterFiles: [
        // Student loan visualisation: the source HTML at student-loan-visualisation.vercel.app
        // does `fetch('./data.json')`. Under the multizone rewrite at /uk/student-loan-visualisation
        // (no trailing slash), the relative URL resolves to /uk/data.json. Proxy it so the
        // figures and table render. Remove once the source repo uses an absolute path or basePath.
        {
          source: "/uk/data.json",
          destination:
            "https://student-loan-visualisation.vercel.app/data.json",
        },
        // PostHog analytics proxy — first-party path bypasses ad blockers that
        // filter *.i.posthog.com. Static rule must come first.
        {
          source: "/ingest/static/:path*",
          destination: "https://us-assets.i.posthog.com/static/:path*",
        },
        {
          source: "/ingest/:path*",
          destination: "https://us.i.posthog.com/:path*",
        },
        // State legislative tracker (Modal)
        {
          source: "/_tracker/:path*",
          destination:
            "https://policyengine--state-legislative-tracker.modal.run/_tracker/:path*",
        },
        // Tracker assets at root paths — temporary until tracker repo updates to use absolute URLs
        {
          source: "/policyengine-favicon.svg",
          destination:
            "https://policyengine--state-legislative-tracker.modal.run/policyengine-favicon.svg",
        },
        {
          source: "/policyengine-logo.svg",
          destination:
            "https://policyengine--state-legislative-tracker.modal.run/policyengine-logo.svg",
        },
        // Slides (Vercel)
        {
          source: "/slides",
          destination: "https://policyengine-slides.vercel.app/slides",
        },
        {
          source: "/slides/:path*",
          destination: "https://policyengine-slides.vercel.app/slides/:path*",
        },
        // Plugin blog (GitHub Pages)
        {
          source: "/plugin-blog",
          destination: "https://policyengine.github.io/plugin-blog/",
        },
        {
          source: "/plugin-blog/:path*",
          destination: "https://policyengine.github.io/plugin-blog/:path*",
        },
        // TAXSIM (Vercel)
        {
          source: "/us/taxsim",
          destination:
            "https://policyengine-taxsim-policy-engine.vercel.app/us/taxsim",
        },
        {
          source: "/us/taxsim/:path*",
          destination:
            "https://policyengine-taxsim-policy-engine.vercel.app/us/taxsim/:path*",
        },
        // Model documentation (Vercel)
        {
          source: "/:countryId/model",
          destination:
            "https://policyengine-model-phi.vercel.app/?country=:countryId",
        },
        {
          source: "/:countryId/model/:path*",
          destination:
            "https://policyengine-model-phi.vercel.app/:path*?country=:countryId",
        },
      ],
    };
  },

  // Production builds skip webpack's persistent cache, which served stale CSS.
  // Tailwind makes src/ a context dependency of globals.css, and the webpack
  // bundled with Next 15.5 can't snapshot a directory that holds symlinks to
  // files (src/data/*.json point into app/src/data). The CSS module is then
  // cached with no record of its inputs, so a build that restores the cache,
  // as Vercel's builds do, reuses the old CSS whatever changed, client
  // components and globals.css included. scripts/check-built-css.mjs fails a
  // build whose CSS lacks a class of a fresh compile, or has a Tailwind
  // utility the fresh compile lacks. It compares class names, not values.
  //
  // A webpack hook also turns off Next's build workers unless they're asked
  // for, hence experimental.webpackBuildWorker. `next dev` runs on Turbopack,
  // which ignores the hook; its "Webpack is configured while Turbopack is not"
  // warning is expected.
  experimental: {
    webpackBuildWorker: true,
  },
  webpack: (config, { dev }) => {
    if (!dev) {
      config.cache = false;
    }
    return config;
  },

  async headers() {
    return [
      {
        source: "/assets/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
