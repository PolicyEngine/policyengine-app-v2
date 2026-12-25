const LEGACY_V1_REPORT_COUNTRY_IDS = ["uk", "us", "ca", "ng"] as const;
const LEGACY_V1_REPORT_SURFACES = ["policy", "household"] as const;
const EXCLUDED_HOST_PREFIXES = ["legacy.", "app."] as const;

// WARNING: These singular route namespaces are permanently reserved for
// legacy-app redirects.
//
// ABSOLUTELY DO NOT add new website or calculator-next routes under:
// - /:countryId/policy
// - /:countryId/policy/*
// - /:countryId/household
// - /:countryId/household/*
//
// Any request matching those paths is redirected to the retired report page by
// this file. Reusing them for the calculator would silently break those pages.
//
// Keep calculator routes on distinct namespaces instead, for example app v3's:
// - /:countryId/build
// - /:countryId/reforms
// - /:countryId/report/:userReportId
// App v2's addresses (/:countryId/policies, /:countryId/report-output/… and
// others) redirect to those pages (calculator-app/next.config.ts).
const LEGACY_V1_REPORT_PATH_PATTERN = new RegExp(
  `^/(?:${LEGACY_V1_REPORT_COUNTRY_IDS.join("|")})/(?:${LEGACY_V1_REPORT_SURFACES.join("|")})(?:/.*)?$`,
);

/**
 * Returns the retired report page's URL for strict v1 report routes, otherwise
 * null. The query is left out: the page doesn't read it, and would pass it, a
 * household's ID included, to Google Analytics.
 *
 * This intentionally matches only the code-proven v1 report surfaces:
 * /:countryId/policy and /:countryId/household.
 * It does not match historical population-impact links.
 */
export function getLegacyAppRedirectUrl(input: URL | string): string | null {
  const url =
    typeof input === "string" ? new URL(input) : new URL(input.toString());

  if (
    EXCLUDED_HOST_PREFIXES.some((prefix) => url.hostname.startsWith(prefix))
  ) {
    return null;
  }

  if (!LEGACY_V1_REPORT_PATH_PATTERN.test(url.pathname)) {
    return null;
  }

  const [, countryId] = url.pathname.split("/");
  return new URL(`/${countryId}/retired-report`, url).toString();
}
