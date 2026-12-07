"use client";

import { use } from "react";
import ModifyReportPage from "@/pages/reportBuilder/ModifyReportPage";
import { decodeReportRouteId } from "@/utils/reportRouting";

export default function ReportConfigRoute({
  params,
  searchParams,
}: {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<{ reportIdEncoding?: string | string[] }>;
}) {
  const { reportId } = use(params);
  const { reportIdEncoding } = use(searchParams);

  return (
    <ModifyReportPage
      userReportId={decodeReportRouteId(reportId, reportIdEncoding)}
    />
  );
}
