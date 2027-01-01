/**
 * Post data transformers for the Next.js website.
 * Processes raw posts.json to generate slugs, extract tags, and create label mappings.
 */

import postsData from "./posts.json";
import appsData from "@/data/apps.json";
import type { BlogPost } from "@/types/blog";
import { postSlug } from "../../../../app/src/data/posts/postSlugs";

// The calculator app shows the same tags on a published report's page.
export {
  getTopicLabel,
  locationLabels,
  topicLabels,
  type TagLabels,
} from "../../../../app/src/data/posts/tagLabels";

export type { BlogPost };

export interface ResearchItem {
  title: string;
  description: string;
  date: string;
  authors: string[];
  tags: string[];
  /**
   * A file in /assets/posts/, a full URL, or a path on policyengine.org
   * such as a published report's picture; "" for none.
   */
  image: string;
  slug: string;
  /**
   * Where the card leads, when not to the item's own place: a published
   * report's page, which app.policyengine.org draws.
   */
  href?: string;
  isApp: boolean;
  countryId: string;
}

const COUNTRY_IDS = ["us", "uk", "ng", "ca", "global"] as const;

/**
 * Newest first. Dates are compared as strings ("2025-10-28" or
 * "2025-10-28 12:00:00"), and equal dates compare equal, so a sort keeps
 * their input order: Array.prototype.sort is stable.
 */
export function compareNewestFirst(
  a: Pick<ResearchItem, "date">,
  b: Pick<ResearchItem, "date">,
): number {
  return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
}

/**
 * The research page's order: newest first, and apps before posts on the same
 * date. Items that still tie keep their order in apps.json or posts.json.
 */
export function compareResearchItems(
  a: Pick<ResearchItem, "date" | "isApp">,
  b: Pick<ResearchItem, "date" | "isApp">,
): number {
  return compareNewestFirst(a, b) || Number(b.isApp) - Number(a.isApp);
}

/**
 * A post's URL slug: its file name up to the first dot, lowercased, with
 * underscores as hyphens. The comparables gate (comparables.ts) and the
 * scorecard's comparables records name posts by it.
 */
export function postSlug(filename: string): string {
  return filename
    .substring(0, filename.indexOf("."))
    .toLowerCase()
    .replace(/_/g, "-");
}

// Lazy-initialized processed data
let _postsSorted: BlogPost[] | null = null;
let _locationTags: string[] | null = null;
let _topicTags: string[] | null = null;

/** Whether a tag names a place (a country, or a place within one). */
function isLocationTag(tag: string): boolean {
  return COUNTRY_IDS.some(
    (countryId) => tag.startsWith(`${countryId}-`) || tag === countryId,
  );
}

function initPosts() {
  if (_postsSorted) return;

  _postsSorted = [...(postsData as BlogPost[])].sort(compareNewestFirst);

  for (const post of _postsSorted) {
    post.slug = postSlug(post.filename);
  }

  const allTags = [...new Set(_postsSorted.flatMap((p) => p.tags))].sort();

  _locationTags = allTags.filter(isLocationTag);

  _topicTags = allTags.filter((tag) => !_locationTags!.includes(tag)).sort();
}

export function getPostsSorted(): BlogPost[] {
  initPosts();
  return _postsSorted!;
}

export function getLocationTags(): string[] {
  initPosts();
  return _locationTags!;
}

export function getTopicTags(): string[] {
  initPosts();
  return _topicTags!;
}

/**
 * The research page's filter options: the tags of the posts and of `items`,
 * split into places and topics, each sorted. A published report can carry a
 * place or a topic that no post has.
 */
export function getFilterTags(
  items: ReadonlyArray<Pick<ResearchItem, "tags">>,
): { locationTags: string[]; topicTags: string[] } {
  const allTags = [
    ...new Set([
      ...getLocationTags(),
      ...getTopicTags(),
      ...items.flatMap((item) => item.tags),
    ]),
  ].sort();
  return {
    locationTags: allTags.filter(isLocationTag),
    topicTags: allTags.filter((tag) => !isLocationTag(tag)),
  };
}

/**
 * The React key for a research card. Post slugs are unique, but an app slug
 * is unique only within its country (the US and UK apps are both "marriage"),
 * so an app's key also names its country. A published report's address is
 * unique across both countries; its key has the same form as an app's, with
 * its own prefix. App and report slugs never contain "/", so distinct items
 * always get distinct keys.
 */
export function getResearchItemKey(
  item: Pick<ResearchItem, "isApp" | "countryId" | "slug" | "href">,
): string {
  if (item.isApp) {
    return `app-${item.countryId}/${item.slug}`;
  }
  return item.href === undefined
    ? `post-${item.slug}`
    : `report-${item.countryId}/${item.slug}`;
}

const POST_COUNTRY_IDS = ["us", "uk", "ca", "ng"];

/**
 * The country a post belongs to: its first country tag, or "us" when it has
 * none. Research cards and llms.txt links use this country.
 */
export function getPostCountryId(post: Pick<BlogPost, "tags">): string {
  return post.tags.find((tag) => POST_COUNTRY_IDS.includes(tag)) || "us";
}

/**
 * Get combined research items (posts + apps with displayWithResearch)
 * in the research page's order (see compareResearchItems).
 */
export function getResearchItems(): ResearchItem[] {
  const postItems: ResearchItem[] = getPostsSorted().map((post) => ({
    title: post.title,
    description: post.description,
    date: post.date,
    authors: post.authors,
    tags: post.tags,
    image: post.image,
    slug: post.slug,
    isApp: false,
    countryId: getPostCountryId(post),
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const apps = appsData as any[];
  const appItems: ResearchItem[] = apps
    .filter((app) => app.displayWithResearch)
    .map((app) => ({
      title: app.title,
      description: app.description,
      date: app.date || "1970-01-01",
      authors: app.authors || [],
      tags: app.tags,
      image: app.image || "",
      slug: app.slug,
      isApp: true,
      countryId: app.countryId,
    }));

  return [...postItems, ...appItems].sort(compareResearchItems);
}
