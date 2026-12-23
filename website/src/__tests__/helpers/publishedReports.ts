import type { PublishedReportCard } from "@/lib/publishedReports";

/**
 * API v2's listing of published reports (`GET /v2/published-reports`), as
 * the website reads it for the research page and the sitemap.
 */

export const US_REPORT_ID = "6a025769-fba6-4e5e-b135-10adbb92c2ae";
export const UK_REPORT_ID = "ae8723cb-9202-4e66-b58c-0a45e864aaba";

/** A US report's card, as the listing gives it. */
export function publishedReportCard(
  overrides: Partial<PublishedReportCard> = {},
): PublishedReportCard {
  return {
    id: US_REPORT_ID,
    slug: "expanding-the-child-tax-credit",
    country_id: "us",
    title: "Expanding the Child Tax Credit",
    summary: "What a larger credit would cost, and who would gain.",
    author_ids: ["max-ghenis"],
    tags: ["tax"],
    report_data_last_modified: "2026-12-18T15:04:05.123456Z",
    image: null,
    ...overrides,
  };
}

/** One page of the listing, as API v2 answers it. */
export function listingAnswer(
  items: PublishedReportCard[],
  { hasMore = false }: { hasMore?: boolean } = {},
): Response {
  return Response.json({
    status: "ok",
    message: null,
    result: { items, offset: 0, limit: 500, has_more: hasMore },
  });
}
