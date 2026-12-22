/**
 * The app v3 pages: Explore, Build, Reforms, a report and a bill report
 * (and the paused Ask page's address), under a country (`/us/build`,
 * `/uk/report/bill/abc`). The workspace's account, administration,
 * invitation and sign-in callback pages are not among them, and
 * FlagshipShell gives those another layout.
 */
const FLAGSHIP_PAGE_PATH = /^\/[^/]+\/(?:explore|build|reforms|ask|report\/[^/]+)(?:[/?#]|$)/;

/** Whether `pathname` is one of those pages. */
export function isFlagshipPagePath(pathname: string): boolean {
  return FLAGSHIP_PAGE_PATH.test(pathname);
}

const FULL_BLEED_PAGE_PATH = /^\/[^/]+\/explore(?:[/?#]|$)/;

/** Whether a v3 page draws to the content area's edges, as Explore's map does. */
export function isFullBleedPagePath(pathname: string): boolean {
  return FULL_BLEED_PAGE_PATH.test(pathname);
}

/** The account and admin settings pages (`/us/account`, `/us/admin/users`), which have a sidebar. */
const SETTINGS_PAGE_PATH = /^\/[^/]+\/(?:account|admin)(?:[/?#]|$)/;

/** Whether `pathname` is a settings page, which keeps its own margin beside its sidebar. */
export function isSettingsPagePath(pathname: string): boolean {
  return SETTINGS_PAGE_PATH.test(pathname);
}
