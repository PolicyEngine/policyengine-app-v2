/**
 * The app v3 pages: Build, Reforms, a report and a bill report (and the
 * paused Ask page's address), under a country (`/us/build`,
 * `/uk/report/bill/abc`). App v2's pages, which E3 · 3 deletes, are not app
 * v3 pages and keep their own layout; every app v2 address redirects to
 * app v3 (next.config.ts), so one shows only for an address the redirects
 * don't match.
 */
const FLAGSHIP_PAGE_PATH = /^\/[^/]+\/(?:build|reforms|ask|report\/[^/]+)(?:[/?#]|$)/;

/** Whether `pathname` is an app v3 page. */
export function isFlagshipPagePath(pathname: string): boolean {
  return FLAGSHIP_PAGE_PATH.test(pathname);
}
