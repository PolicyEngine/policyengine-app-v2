/**
 * The app v3 pages: Build, Reforms, a report and a bill report (and the
 * paused Ask page's address), under a country (`/us/build`,
 * `/uk/report/bill/abc`). The shell also hosts app v2's pages, which
 * E3 · 3 deletes, in a tab that opened one before every app v2 address
 * redirected to app v3; those are not app v3 pages and keep their own
 * layout.
 */
const FLAGSHIP_PAGE_PATH = /^\/[^/]+\/(?:build|reforms|ask|report\/[^/]+)(?:[/?#]|$)/;

/** Whether `pathname` is an app v3 page. */
export function isFlagshipPagePath(pathname: string): boolean {
  return FLAGSHIP_PAGE_PATH.test(pathname);
}
