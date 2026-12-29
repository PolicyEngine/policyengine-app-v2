"use client";

import dynamic from "next/dynamic";

/** The chart, drawn in the browser, as on the report's page. */
export const ChartPictureLoader = dynamic(
  () => import("@/components/flagship/chartPicture/ChartPicture"),
  { ssr: false },
);
