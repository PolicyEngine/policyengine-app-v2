"use client";

import dynamic from "next/dynamic";

// Client-only: the page's data (localStorage provenance, calculation
// polling) is browser-side.
const FlagshipReportPage = dynamic(
  () => import("@/pages/flagship/Report.page"),
  {
    ssr: false,
  },
);

/** The report's page, drawn in the browser. */
export function ReportLoader({ userReportId }: { userReportId: string }) {
  return <FlagshipReportPage userReportId={userReportId} />;
}
