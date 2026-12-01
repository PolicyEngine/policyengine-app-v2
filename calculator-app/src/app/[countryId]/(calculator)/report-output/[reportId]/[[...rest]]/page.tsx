"use client";

import { use } from "react";
import ReportOutputPage from "@/pages/ReportOutput.page";
import { decodeReportRouteId } from "@/utils/reportRouting";

export default function ReportOutputRoute({
  params,
  searchParams,
}: {
  params: Promise<{ reportId: string; rest?: string[] }>;
  searchParams: Promise<{ reportIdEncoding?: string | string[] }>;
}) {
  const { reportId, rest } = use(params);
  const { reportIdEncoding } = use(searchParams);
  const subpage = rest?.[0];
  const view = rest?.[1];

  return (
    <ReportOutputPage
      reportId={decodeReportRouteId(reportId, reportIdEncoding)}
      subpage={subpage}
      view={view}
    />
  );
}
