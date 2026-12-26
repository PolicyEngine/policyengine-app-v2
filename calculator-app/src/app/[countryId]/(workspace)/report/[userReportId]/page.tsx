"use client";

import { use } from "react";
import dynamic from "next/dynamic";

// Client-only: the page's data (localStorage provenance, calculation
// polling) is browser-side.
const FlagshipReportPage = dynamic(
  () => import("@/pages/flagship/Report.page"),
  {
    ssr: false,
  },
);

export default function FlagshipReportRoute({
  params,
}: {
  params: Promise<{ userReportId: string }>;
}) {
  const { userReportId } = use(params);

  return <FlagshipReportPage userReportId={userReportId} />;
}
