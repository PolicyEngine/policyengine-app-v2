"use client";

import dynamic from "next/dynamic";

/** The author's page, loaded only in the browser: its charts can't be drawn on the server. */
const PublishReportLoader = dynamic(
  () => import("@/pages/flagship/PublishReport.page"),
  { ssr: false },
);

export default PublishReportLoader;
