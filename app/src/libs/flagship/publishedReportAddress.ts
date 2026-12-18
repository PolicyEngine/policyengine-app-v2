/**
 * The addresses of a published report's public page. This module imports
 * nothing, so the app's server, its pages and their tests can all use it.
 */

/** The website, which draws the research page and holds the authors' pictures. */
export const WEBSITE_ORIGIN = 'https://www.policyengine.org';

/**
 * The slugs that API v2 accepts: the words of a published report's address,
 * in lower case with single hyphens between them, at most 100 characters.
 */
export const PUBLISHED_REPORT_SLUG_PATTERN = /^(?=.{1,100}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A public page's path, for every link to one, so that the reader stays on
 * the host they opened it on. `runId` names an older version of the page.
 */
export function publishedReportPath(countryId: string, slug: string, runId?: string): string {
  const path = `/${countryId}/research/${slug}`;
  return runId ? `${path}?run=${encodeURIComponent(runId)}` : path;
}

/** A public page's full address on policyengine.org, for search engines and sharing cards. */
export function publishedReportUrl(countryId: string, slug: string): string {
  return `${WEBSITE_ORIGIN}${publishedReportPath(countryId, slug)}`;
}
