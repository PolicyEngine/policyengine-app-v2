import { postSlugs } from "../../../app/src/data/posts/postSlugs";

const APP_ORIGIN = "https://app.policyengine.org";

/** A page directly under /us/research/ or /uk/research/, by its name. */
const RESEARCH_PAGE_PATTERN = /^\/(?:us|uk)\/research\/([^/]+)$/;

/** The date that posts' older addresses have in front of the name. */
const DATE_PREFIX_PATTERN = /^\d{4}-\d{2}-\d{2}-/;

const POST_SLUGS: ReadonlySet<string> = new Set(postSlugs());

/**
 * The address of app v3's page for `requestUrl`, when its name under
 * /research/ is not a research post's, so that it can be a published
 * report's. Null for a post, with or without a date in front of its name,
 * and for every other path: the website answers those.
 */
export function getPublishedReportRewriteUrl(
  requestUrl: string,
): string | null {
  const { pathname, search } = new URL(requestUrl);
  const name = RESEARCH_PAGE_PATTERN.exec(pathname)?.[1];
  if (
    !name ||
    POST_SLUGS.has(name) ||
    POST_SLUGS.has(name.replace(DATE_PREFIX_PATTERN, ""))
  ) {
    return null;
  }
  return `${APP_ORIGIN}${pathname}${search}`;
}
