/**
 * The app v3 pages: Explore, Build, Reforms, saved households, Tracked bills,
 * a report, a report's publish page and a bill report (and the paused Ask
 * page's address), under a country (`/us/build`, `/uk/households`,
 * `/us/bills`, `/us/report/abc/publish`, `/uk/report/bill/abc`). The
 * workspace's account, administration, invitation and sign-in callback pages
 * are not among them, and FlagshipShell gives those another layout.
 */
const FLAGSHIP_PAGE_PATH =
  /^\/[^/]+\/(?:explore|build|reforms|households|bills|ask|report\/[^/]+)(?:[/?#]|$)/;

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

/**
 * The page where an author publishes a report (`/us/report/abc123/publish`),
 * which fills the content area to its edges. A bill report's address
 * (`/us/report/bill/...`) is never that page, whatever the bill's ID.
 */
const PUBLISH_PAGE_PATH = /^\/[^/]+\/report\/(?!bill\/)[^/]+\/publish(?:[/?#]|$)/;

/** Whether `pathname` is the publish page, which has no side margin around it. */
export function isPublishPagePath(pathname: string): boolean {
  return PUBLISH_PAGE_PATH.test(pathname);
}
