import type { Metadata } from "next";
import { Suspense } from "react";
import {
  publishedReportItems,
  readPublishedReports,
} from "@/lib/publishedReports";
import ResearchClient from "./ResearchClient";

// Published reports come from API v2: Next.js regenerates the page on the
// first request more than 5 minutes after it last did
// (PUBLISHED_REPORTS_REVALIDATE_SECONDS).
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Research and analysis",
  description:
    "PolicyEngine research on tax and benefit policy: technical reports, policy analyses, and interactive explorers of specific policies, bills, and events.",
};

export default async function ResearchPage({
  params,
}: {
  params: Promise<{ countryId: string }>;
}) {
  const { countryId } = await params;
  // Both countries' reports: the page's location filter can show either.
  const publishedReports = publishedReportItems(await readPublishedReports());
  return (
    <Suspense>
      <ResearchClient
        countryId={countryId}
        publishedReports={publishedReports}
      />
    </Suspense>
  );
}
