// Reports their authors have published, as policyengine.org's research page
// and sitemap list them. API v2 lists them (`GET /v2/published-reports`);
// each opens on its own page, at /{country}/research/{address}, which
// policyengine.org passes to app.policyengine.org.

import { PublicApiUnavailableError } from "@policyengine/public-api-forwarding";

import { type ResearchItem } from "@/data/posts/postTransformers";
import { websitePublicApi } from "@/lib/publicApi/forwarder";
import { getPublishedReportRewriteUrl } from "@/lib/publishedReportRewrite";
import { REDIRECTED_RESEARCH_SLUGS } from "../../../app/src/data/posts/postSlugs";
import { publishedReportImagePath } from "../../../app/src/libs/flagship/publishedReportImage";

/** The countries whose reports can be published. */
const PUBLISHING_COUNTRIES = ["us", "uk"] as const;

/**
 * The most reports a country lists: API v2's largest page. Its newest
 * reports come first, so only older ones go without a card.
 */
export const PUBLISHED_REPORTS_PER_COUNTRY = 500;

/** How long Next.js keeps a country's list before reading it again: 5 minutes. */
export const PUBLISHED_REPORTS_REVALIDATE_SECONDS = 300;

/**
 * How long a read of a country's list may take in all, the server
 * credential's request included, before the page goes without it.
 */
const LISTING_TIMEOUT_MILLISECONDS = 10_000;

/** A published report's card, as API v2's `PublishedReportCardItem` gives it. */
export interface PublishedReportCard {
  /** The saved report's ID, which is the published report's own. */
  id: string;
  /** The page's address under /{country}/research/. */
  slug: string;
  country_id: string;
  /** The saved report's name; null when it has none. */
  title: string | null;
  summary: string;
  author_ids: string[];
  tags: string[];
  /** When the page last moved to newer results, as an ISO 8601 date and time. */
  report_data_last_modified: string;
  /** The card's picture; null when it has none. */
  image: { media_type: string; sha256: string } | null;
}

interface PublishedReportPage {
  items: PublishedReportCard[];
  has_more: boolean;
}

const isString = (value: unknown): value is string => typeof value === "string";
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isString);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isPublishedReportCard(value: unknown): value is PublishedReportCard {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.slug) &&
    isString(value.country_id) &&
    (value.title === null || isString(value.title)) &&
    isString(value.summary) &&
    isStringList(value.author_ids) &&
    isStringList(value.tags) &&
    isString(value.report_data_last_modified) &&
    (value.image === null ||
      (isRecord(value.image) &&
        isString(value.image.media_type) &&
        isString(value.image.sha256)))
  );
}

/**
 * The listing's page, when the answer's body is one; otherwise null. A card
 * the website can't read is left out, and the log names it, so that the
 * country's other cards still show.
 */
function publishedReportPage(
  body: unknown,
  countryId: string,
): PublishedReportPage | null {
  const result = isRecord(body) ? body.result : undefined;
  if (
    !isRecord(result) ||
    !Array.isArray(result.items) ||
    typeof result.has_more !== "boolean"
  ) {
    return null;
  }
  const items = result.items.filter(
    (item: unknown): item is PublishedReportCard => {
      if (isPublishedReportCard(item)) {
        return true;
      }
      const id =
        isRecord(item) && isString(item.id) ? item.id : "without an ID";
      console.error(
        `Published reports for ${countryId}: the card of ${id} is not one the research page can read, so it doesn't list it.`,
      );
      return false;
    },
  );
  return { items, has_more: result.has_more };
}

/** One country's newest published reports. Throws an Error that says why it can't. */
async function readCountry(countryId: string): Promise<PublishedReportCard[]> {
  // fetchFromServer's own limit covers only the request for the list, not
  // the request for the server credential before it.
  const timeout = new AbortController();
  const timer = setTimeout(
    () =>
      timeout.abort(
        new Error(
          `The read of API v2's list, the server credential's request included, took more than ${LISTING_TIMEOUT_MILLISECONDS / 1000} seconds.`,
        ),
      ),
    LISTING_TIMEOUT_MILLISECONDS,
  );
  try {
    return await readCountryUntil(countryId, timeout.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function readCountryUntil(
  countryId: string,
  signal: AbortSignal,
): Promise<PublishedReportCard[]> {
  const response = await websitePublicApi.fetchFromServer(
    {
      method: "GET",
      path: "/v2/published-reports",
      query: new URLSearchParams({
        country_id: countryId,
        limit: String(PUBLISHED_REPORTS_PER_COUNTRY),
      }),
    },
    {
      next: { revalidate: PUBLISHED_REPORTS_REVALIDATE_SECONDS },
      timeoutMilliseconds: LISTING_TIMEOUT_MILLISECONDS,
      signal,
    },
  );
  if (!response.ok) {
    throw new Error(`API v2 answered HTTP ${response.status}.`);
  }
  const page = publishedReportPage(
    await response.json().catch(() => null),
    countryId,
  );
  if (page === null) {
    throw new Error("API v2's answer is not a page of published reports.");
  }
  if (page.has_more) {
    console.error(
      `Published reports for ${countryId}: more than ${PUBLISHED_REPORTS_PER_COUNTRY}; only the newest ${PUBLISHED_REPORTS_PER_COUNTRY} have cards.`,
    );
  }
  return page.items;
}

/**
 * Every country's newest published reports, the US's first. A country whose
 * list can't be read adds none, and the log says why: the research page and
 * the sitemap still list the posts and tools, and a build that can't reach
 * API v1 still succeeds.
 */
export async function readPublishedReports(): Promise<PublishedReportCard[]> {
  const countries = await Promise.all(
    PUBLISHING_COUNTRIES.map(async (countryId) => {
      try {
        return await readCountry(countryId);
      } catch (error) {
        const reason =
          error instanceof PublicApiUnavailableError
            ? `${error.reason}: ${error.message}`
            : error instanceof Error
              ? error.message
              : String(error);
        console.error(
          `Published reports for ${countryId} could not be read (${reason}). The research page lists none of them.`,
        );
        return [];
      }
    }),
  );
  return countries.flat();
}

/**
 * Whether the website itself answers /{country}/research/{slug}, so that a
 * published report there would never show: a research post's page, with or
 * without a date in front of its name (as the middleware decides), or a
 * redirect in next.config.ts.
 */
function websiteAnswers(countryId: string, slug: string): boolean {
  return (
    // next.config.ts redirects these names only under /us/research/.
    (countryId === "us" && REDIRECTED_RESEARCH_SLUGS.includes(slug)) ||
    getPublishedReportRewriteUrl(
      `https://www.policyengine.org/${countryId}/research/${slug}`,
    ) === null
  );
}

/** An ISO 8601 date and time as the posts' dates are written: "2026-12-18 15:04:05", in UTC. */
function researchDate(isoDateTime: string): string | null {
  const moment = new Date(isoDateTime);
  if (Number.isNaN(moment.getTime())) {
    return null;
  }
  return moment.toISOString().slice(0, 19).replace("T", " ");
}

/**
 * The research page's items for published reports: an article each, dated
 * when its results last changed, which opens the report's own page. A card
 * with no title, with no date it can read, or at an address that the website
 * gives to a research post or a redirect, gets none, and the log says why.
 */
export function publishedReportItems(
  cards: readonly PublishedReportCard[],
): ResearchItem[] {
  return cards.flatMap((card) => {
    if (card.title === null) {
      console.error(
        `The published report ${card.id} has no title, so the research page doesn't list it.`,
      );
      return [];
    }
    if (websiteAnswers(card.country_id, card.slug)) {
      console.error(
        `The published report ${card.id} has an address that the website gives to a research post or a redirect, "${card.slug}", so the research page doesn't list it.`,
      );
      return [];
    }
    const date = researchDate(card.report_data_last_modified);
    if (date === null) {
      console.error(
        `The published report ${card.id} has no date the research page can read ("${card.report_data_last_modified}"), so it doesn't list it.`,
      );
      return [];
    }
    return [
      {
        title: card.title,
        description: card.summary,
        date,
        authors: card.author_ids,
        tags: card.tags.includes(card.country_id)
          ? card.tags
          : [...card.tags, card.country_id],
        image: card.image
          ? publishedReportImagePath(card.country_id, card.id)
          : "",
        slug: card.slug,
        href: `/${card.country_id}/research/${card.slug}`,
        isApp: false,
        countryId: card.country_id,
      },
    ];
  });
}
