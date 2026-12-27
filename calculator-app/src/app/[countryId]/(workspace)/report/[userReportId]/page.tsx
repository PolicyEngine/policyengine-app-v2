import type { Metadata } from "next";
import {
  CHART_PICTURE_SIZE,
  chartPicturePath,
  parseSharedChart,
  sharedChartReportYear,
  sharedChartTitle,
} from "@/libs/flagship/sharedCharts";
import { hasSharedChart, readLinkedReport } from "../../../../api/linkedReport";
import { ownOrigin } from "../../../../ownOrigin";
import { ReportLoader } from "./ReportLoader";

type AddressValue = string | string[] | undefined;

interface ReportPageProperties {
  params: Promise<{ countryId: string; userReportId: string }>;
  searchParams: Promise<{ chart?: AddressValue; run?: AddressValue }>;
}

const firstOf = (value: AddressValue) =>
  Array.isArray(value) ? value[0] : value;

/**
 * For the link of a chart (`?chart=`), what the sites it is posted on show:
 * the chart's title and its picture, both from one read of the report. Any
 * other address, or a chart that the report doesn't have now, has the app's
 * own title and no picture, and the page opens as usual.
 */
export async function generateMetadata({
  params,
  searchParams,
}: ReportPageProperties): Promise<Metadata> {
  const { countryId, userReportId } = await params;
  const { chart: chartInAddress, run } = await searchParams;
  const chart = parseSharedChart(firstOf(chartInAddress));
  const origin = ownOrigin();
  if (!chart || !origin) {
    return {};
  }
  try {
    const linked = await readLinkedReport(
      countryId,
      userReportId,
      firstOf(run) || null,
      sharedChartReportYear(chart),
    );
    if (!linked || !(await hasSharedChart(linked.report, countryId, chart))) {
      return {};
    }
    const { name, report, runId } = linked;
    const chartTitle = sharedChartTitle(report, chart);
    const title = name ? `${chartTitle}: ${name}` : chartTitle;
    const reportId = report.id;
    const url = `${origin}${chartPicturePath({ countryId, reportId, runId, chart })}`;
    return {
      title,
      openGraph: { title, images: [{ url, ...CHART_PICTURE_SIZE }] },
      twitter: { card: "summary_large_image", title, images: [url] },
    };
  } catch (error) {
    console.error("[Shared chart] The link's report could not be read:", error);
    return {};
  }
}

export default async function ReportPage({ params }: ReportPageProperties) {
  const { userReportId } = await params;
  return <ReportLoader userReportId={userReportId} />;
}
