/**
 * The addresses of a published report's public page. This module imports
 * nothing, so the app's server, its pages and their tests can all use it.
 */

/**
 * The slugs that API v2 accepts: the words of a published report's address,
 * in lower case with single hyphens between them, at most 100 characters.
 */
export const PUBLISHED_REPORT_SLUG_PATTERN = /^$/;

/**
 * A public page's path, for every link to one, so that the reader stays on
 * the host they opened it on. `runId` names an older version of the page.
 */
export function publishedReportPath(_countryId: string, _slug: string, _runId?: string): string {
  return '';
}

/** A public page's full address on policyengine.org, for search engines and sharing cards. */
export function publishedReportUrl(_countryId: string, _slug: string): string {
  return '';
}
