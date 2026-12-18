import type { ReactElement } from "react";
import type { Metadata } from "next";
import type { PublishedReportContentProperties } from "@/components/flagship/publishedReport/PublishedReportContent";

interface PublishedReportPageProperties {
  params: Promise<{ countryId: string; slug: string }>;
  searchParams: Promise<{ run?: string | string[] }>;
}

export async function generateMetadata(
  _properties: PublishedReportPageProperties,
): Promise<Metadata> {
  return {};
}

/** A published report's public page. */
export default async function PublishedReportPage(
  _properties: PublishedReportPageProperties,
): Promise<ReactElement<PublishedReportContentProperties> | null> {
  return null;
}
