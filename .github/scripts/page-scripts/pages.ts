/**
 * The pages that the daily page check opens, as JSON.
 *
 *   bun .github/scripts/page-scripts/pages.ts [sitemap.xml]
 *
 * It reads the routing the sites use: the website's next.config.ts and
 * vercel.json, and the page files of the website and the calculator. Every
 * rule gives a page to open or is named in NOT_PAGES with the reason. A rule
 * in neither comes out as `unclassified`, which fails the check.
 */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { countryIds } from "../../../app/src/libs/countries";
import nextConfig from "../../../website/next.config";
import { appZoneApiRewrites } from "../../../website/src/data/appZoneRoutes";
import { policyEngineIconRewrites } from "../../../website/src/data/policyEngineIconRewrites";
import { VALID_COUNTRIES } from "../../../website/src/lib/countries";
import { getPublishedReportRewriteUrl } from "../../../website/src/lib/publishedReportRewrite";
import vercelConfig from "../../../website/vercel.json";
import { extractSitemapLocs } from "../audit-app-zone-shell.mjs";

type Site = "website" | "calculator";

export interface Rule {
  site: Site;
  source: string;
  /** Where a rewrite or redirect leads; a page file has none. */
  destination?: string;
  redirect?: boolean;
}

export interface Page {
  url: string;
  /** One of our two applications serves it, not a tool behind a rewrite. */
  own: boolean;
  /** Its Vercel project may be paused; see PAUSED. */
  paused?: boolean;
}

export interface PageList {
  rules: number;
  pages: Page[];
  notPages: { rule: string; reason: string }[];
  unclassified: string[];
  /** What the list should have and doesn't, such as the published report. */
  missing: string[];
}

export const ORIGINS: Record<Site, string> = {
  website: "https://www.policyengine.org",
  calculator: "https://app.policyengine.org",
};

const COUNTRIES: Record<Site, readonly string[]> = {
  website: VALID_COUNTRIES,
  calculator: countryIds,
};

/** Research articles to open, one with a chart and one with a video. */
export const ARTICLES = {
  chart: "/uk/research/fuel-duty-cut-extension",
  video: "/us/research/us-givecalc-2026-rules",
};

/** A rule whose name can't be filled in from a list, and the pages to open. */
const EXAMPLES: Record<string, string[]> = {
  "website /:countryId/research/:slug": Object.values(ARTICLES),
};

/**
 * Tools whose Vercel project PolicyEngine paused on purpose, as in
 * audit-app-zone-shell.mjs. While Vercel answers that the project is paused
 * there is no page to check; any other answer is checked as usual.
 */
const PAUSED = ["/uk/uk-salary-sacrifice-tool"];

const sources = (rules: { source: string }[]) =>
  rules.map(({ source }) => `website ${source}`);

/** The rules that serve no page of their own, by reason. */
const NOT_PAGES: Record<string, string[]> = {
  icon: [
    ...sources(policyEngineIconRewrites),
    "website /policyengine-logo.svg",
  ],
  asset: [
    "website /_zones/policyengine-app/:path*",
    "website /_zones/property-tax-relief/:path*",
    "website /_zones/household-api-docs/:path*",
    "website /2026-year-in-review/:path*",
    "website /2025-year-in-review/:path*",
    "website /_tracker/:path*",
  ],
  data: [
    "website /uk/data.json",
    "website /robots.txt",
    "website /sitemap.xml",
  ],
  API: sources(appZoneApiRewrites),
  "counting address": [
    "website /ingest/static/:path*",
    "website /ingest/:path*",
  ],
  "needs an ID or a version": [
    "website /releases/:version",
    "calculator /:countryId/chart-picture-page/:reportId/:runId/:chart",
    "calculator /:countryId/households/:savedHouseholdId",
    "calculator /:countryId/report/:userReportId",
    "calculator /:countryId/report/:userReportId/publish",
    "calculator /:countryId/report/bill/:billId",
    // The website passes published reports on; the sitemap names one.
    "calculator /:countryId/research/:slug",
  ],
  "needs a sign-in or an invitation": [
    "calculator /:countryId/account",
    "calculator /:countryId/account/data",
    "calculator /:countryId/admin/invitations",
    "calculator /:countryId/admin/users",
    "calculator /:countryId/callback",
    "calculator /:countryId/invitations/accept",
    "calculator /invitations/accept",
  ],
};

/** `/us/taxsim/?country=uk` as `/us/taxsim`. */
const plainPath = (path: string) =>
  path.replace(/[?#].*$/, "").replace(/(.)\/+$/, "$1");

/** `/us/tool/:path*` as `/us/tool`. */
const withoutRest = (path: string) =>
  plainPath(path).replace(/\/:path\*$/, "") || "/";

function forCountries(site: Site, path: string): string[] {
  return path.includes("/:countryId")
    ? COUNTRIES[site].map((id) => path.replace("/:countryId", `/${id}`))
    : [path];
}

/** Every rule as a page to open, a named exception, or unclassified. */
export function buildList(rules: Rule[], sitemap: string[] | null): PageList {
  const pages = new Map<string, Page>();
  const list: PageList = {
    rules: rules.length,
    pages: [],
    notPages: [],
    unclassified: [],
    missing: [],
  };
  const reasons = new Map(
    Object.entries(NOT_PAGES).flatMap(([reason, names]) =>
      names.map((name) => [name, reason] as const),
    ),
  );

  // The paths that a tool's own site answers for, each with all below it.
  const toolPaths = rules
    .filter((rule) => !rule.redirect && /^https?:/.test(rule.destination ?? ""))
    .filter(({ site, source }) => !reasons.has(`${site} ${source}`))
    .flatMap(({ site, source }) => forCountries(site, withoutRest(source)));
  const isTool = (path: string) =>
    toolPaths.some((tool) => path === tool || path.startsWith(`${tool}/`));

  const add = (site: Site, path: string) => {
    const url = ORIGINS[site] + path;
    pages.set(url, {
      url,
      own: site === "calculator" || !isTool(path),
      ...(site === "website" && PAUSED.includes(path) && { paused: true }),
    });
  };

  // Rules with an address of their own first: the others lean on them.
  const isExact = (rule: Rule) =>
    !rule.redirect && !rule.source.endsWith("/:path*");
  const exact = new Set(
    rules
      .filter(isExact)
      .map(({ site, source }) => `${site} ${plainPath(source)}`),
  );
  const ordered = [
    ...rules.filter(isExact),
    ...rules.filter((rule) => !isExact(rule)),
  ];

  for (const rule of ordered) {
    const { site, source, destination = "", redirect } = rule;
    const name = `${site} ${source}`;
    const leavesOurSites =
      redirect &&
      URL.canParse(destination) &&
      !Object.values(ORIGINS).includes(new URL(destination).origin);
    const reason =
      reasons.get(name) ?? (leavesOurSites ? "another site" : undefined);
    if (reason) {
      list.notPages.push({ rule: name, reason });
      continue;
    }

    // A redirect has no page of its own: its page is the one it leads to.
    const path = withoutRest(redirect ? destination : source);
    const key = `${site} ${path}`;
    const examples = EXAMPLES[key];
    const unknown =
      /[:*()]/.test(path.replace("/:countryId", "")) ||
      /^\/api\/|\.\w+$/.test(path) ||
      // Anything under an address: covered by the address, if it has a page.
      (!redirect && !isExact(rule) && !exact.has(key));
    let paths = examples ?? (unknown ? [] : forCountries(site, path));
    // A redirect for every country can lead to a tool that only some have.
    if (redirect && !examples && path.includes("/:countryId")) {
      paths = paths.filter((each) => pages.has(ORIGINS[site] + each));
    }
    if (paths.length === 0) list.unclassified.push(name);
    for (const each of paths) add(site, each);
  }

  // The public sitemap names pages that no rule does: pages further down in
  // a tool, and published reports, of which one is enough.
  const locations = (sitemap ?? [])
    .filter((location) => URL.canParse(location))
    .map((location) => new URL(location))
    .filter(({ origin }) => origin === ORIGINS.website);
  const report = locations.find(({ href }) =>
    getPublishedReportRewriteUrl(href),
  );
  if (report) add("website", report.pathname);
  else list.missing.push("a published report from the public sitemap");
  for (const { pathname } of locations) {
    if (!/^\/[^/]+\/research\/./.test(pathname)) {
      add("website", plainPath(pathname));
    }
  }

  list.pages = [...pages.values()];
  return list;
}

/** The pages that an application's own files serve, such as `/:countryId`. */
function pageFiles(site: Site, folder: string): Rule[] {
  const directory = fileURLToPath(new URL(folder, import.meta.url));
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .map((file) => `/${file}`)
    .filter((file) => /\/page\.(tsx?|jsx?|mdx?)$/.test(file))
    .map((file) => file.split("/").slice(1, -1))
    .map((parts) => parts.filter((part) => !/^\(.*\)$/.test(part)))
    .map((parts) => parts.map((part) => part.replace(/^\[(.+)\]$/, ":$1")))
    .map((parts) => ({ site, source: `/${parts.join("/")}` }))
    .sort((a, b) => (a.source < b.source ? -1 : 1));
}

/** Every routing rule of the two sites that can serve a page. */
export async function readRules(): Promise<Rule[]> {
  const rewrites = (await nextConfig.rewrites?.()) ?? [];
  const redirects = (await nextConfig.redirects?.()) ?? [];
  const website = (
    rules: { source: string; destination: string }[],
    redirect: boolean,
  ): Rule[] =>
    rules.map(({ source, destination }) => ({
      site: "website",
      source,
      destination,
      redirect,
    }));
  return [
    ...website(Object.values(rewrites).flat(), false),
    ...website(vercelConfig.rewrites, false),
    ...pageFiles("website", "../../../website/src/app"),
    ...pageFiles("calculator", "../../../calculator-app/src/app"),
    ...website(redirects, true),
    ...website(vercelConfig.redirects, true),
  ];
}

if (import.meta.main) {
  const file = process.argv[2];
  let sitemap: string[] | null = null;
  try {
    if (file) sitemap = extractSitemapLocs(readFileSync(file, "utf8"));
  } catch {
    // Without a sitemap the list says what is missing, and the check fails.
  }
  console.log(
    JSON.stringify(buildList(await readRules(), sitemap), undefined, 2),
  );
}
