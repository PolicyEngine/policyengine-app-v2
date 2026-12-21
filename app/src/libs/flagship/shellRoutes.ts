/**
 * The app v3 pages: Build, Reforms, a report and a bill report (and the
 * paused Ask page's address), under a country (`/us/build`,
 * `/uk/report/bill/abc`). The workspace's account, administration,
 * invitation and sign-in callback pages are not among them, and
 * FlagshipShell gives those another layout.
 */
const FLAGSHIP_PAGE_PATH = /^\/[^/]+\/(?:build|reforms|ask|report\/[^/]+)(?:[/?#]|$)/;

/** Whether `pathname` is one of those pages. */
export function isFlagshipPagePath(pathname: string): boolean {
  return FLAGSHIP_PAGE_PATH.test(pathname);
}

/** A report page: an economy or household report (`/us/report/abc`) or a bill's (`/uk/report/bill/abc`). */
const REPORT_PAGE_PATH = /^\/[^/]+\/report\/[^/?#]+/;

/** Whether `pathname` is a report page, which sets its own margins. */
export function isReportPagePath(pathname: string): boolean {
  return REPORT_PAGE_PATH.test(pathname);
}
