import { cache, type ReactElement } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { components } from "@/api/publicApi/schema";
import type { ArticleAuthor } from "@/components/article/ArticleLayout";
import {
  PublishedReportContent,
  type PublishedReportContentProperties,
} from "@/components/flagship/publishedReport/PublishedReportContent";
import authorRecords from "@/data/posts/authors.json";
import {
  PUBLISHED_REPORT_SLUG_PATTERN,
  publishedReportPath,
  publishedReportUrl,
  WEBSITE_ORIGIN,
} from "@/libs/flagship/publishedReportAddress";
import { publishedReportImagePath } from "@/libs/flagship/publishedReportImage";
import { calculatorPublicApi } from "../../../../api/calculatorPublicApi";
import { LazyPublishedReportCard } from "./PublishedReportCards";

type Schemas = components["schemas"];

interface PublishedReportPageProperties {
  params: Promise<{ countryId: string; slug: string }>;
  searchParams: Promise<{ run?: string | string[] }>;
}

/** The countries that have published reports. */
const PUBLISHING_COUNTRIES = ["us", "uk"];

/**
 * Reads one answer of API v2's, kept by nothing, so a page its author takes
 * down is gone at once. Throws when API v1 can't answer, for error.tsx.
 */
async function readFromApiV2<Result>(
  path: string,
  query: Record<string, string>,
): Promise<Result> {
  const response = await calculatorPublicApi.fetchFromServer(
    { method: "GET", path, query: new URLSearchParams(query) },
    { next: { revalidate: 0 } },
  );
  if (response.status === 404) {
    notFound();
  }
  if (!response.ok) {
    throw new Error(`GET ${path} answered ${response.status}`);
  }
  const { result } = (await response.json()) as { result: Result };
  return result;
}

/** The published report that has, or once had, this address. */
const readPublishedReportCard = cache(
  async (countryId: string, slug: string) => {
    const { items } = await readFromApiV2<Schemas["PublishedReportPageResult"]>(
      "/v2/published-reports",
      { country_id: countryId, slug },
    );
    return items.length > 0 ? items[0] : notFound();
  },
);

/** A published report at its newest version, or at the one calculated by `runId`. */
const readPublishedReport = cache(
  async (countryId: string, userReportId: string, runId: string | null) => {
    const { item } = await readFromApiV2<
      Schemas["PublishedReportDetailResult"]
    >(`/v2/published-reports/${userReportId}`, {
      country_id: countryId,
      ...(runId ? { run_id: runId } : {}),
    });
    return item;
  },
);

/** The published report at the page's address, with the run the address names, if any. */
async function readAddress({
  params,
  searchParams,
}: PublishedReportPageProperties) {
  const { countryId, slug } = await params;
  const { run } = await searchParams;
  if (
    !PUBLISHING_COUNTRIES.includes(countryId) ||
    !PUBLISHED_REPORT_SLUG_PATTERN.test(slug)
  ) {
    notFound();
  }
  const card = await readPublishedReportCard(countryId, slug);
  return { countryId, slug, card, runId: Array.isArray(run) ? run[0] : run };
}

/** The authors as the page names them. Their email addresses stay on the server. */
function articleAuthors(authorIds: string[]): ArticleAuthor[] {
  const records: Record<
    string,
    { name: string; title?: string; headshot?: string }
  > = authorRecords;
  return authorIds
    .filter((id) => Object.hasOwn(records, id))
    .map((id) => {
      const { name, title, headshot } = records[id];
      return {
        id,
        name,
        title,
        headshot: headshot && `${WEBSITE_ORIGIN}/assets/authors/${headshot}`,
      };
    });
}

export async function generateMetadata(
  properties: PublishedReportPageProperties,
): Promise<Metadata> {
  const { countryId, card } = await readAddress(properties);
  const item = await readPublishedReport(countryId, card.id, null);
  const title = item.title ?? undefined;
  const address = publishedReportUrl(countryId, item.slug);
  return {
    title,
    description: item.summary,
    alternates: { canonical: address },
    openGraph: {
      title,
      description: item.summary,
      type: "article",
      url: address,
      // From policyengine.org, which passes the picture's address to this app.
      ...(item.image && {
        images: [
          `${WEBSITE_ORIGIN}${publishedReportImagePath(countryId, item.id)}`,
        ],
      }),
    },
  };
}

/** A published report's public page. */
export default async function PublishedReportPage(
  properties: PublishedReportPageProperties,
): Promise<ReactElement<PublishedReportContentProperties>> {
  const { countryId, slug, card, runId } = await readAddress(properties);
  if (card.slug !== slug) {
    redirect(publishedReportPath(countryId, card.slug, runId));
  }
  let item = await readPublishedReport(countryId, card.id, null);
  if (runId && runId !== item.version.run_id) {
    // A run that no version a reader may open has: the page itself is still there.
    if (!item.versions.some((version) => version.run_id === runId)) {
      redirect(publishedReportPath(countryId, slug));
    }
    item = await readPublishedReport(countryId, card.id, runId);
  }
  return (
    <PublishedReportContent
      shown={item}
      authors={articleAuthors(item.author_ids)}
      Card={LazyPublishedReportCard}
    />
  );
}
