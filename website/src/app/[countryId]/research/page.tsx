import type { Metadata } from "next";
import { Suspense } from "react";
import ResearchClient from "./ResearchClient";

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
  return (
    <Suspense>
      <ResearchClient countryId={countryId} />
    </Suspense>
  );
}
