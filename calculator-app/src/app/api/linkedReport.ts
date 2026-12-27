// Reads a report for the tags of a chart's link and for the picture those
// tags name: what anyone holding the link can read, with no user's credential.
//
// Not a route: Next.js serves only route.ts files in this directory.

import type { components } from "@/api/publicApi/schema";
import type { V2ReportItem } from "@/api/v2Reports";
import { isCountryId, type CountryId } from "@/libs/countries";
import {
  offersSharedChart,
  parseSharedChart,
  sharedChartReportYear,
  type SharedChart,
} from "@/libs/flagship/sharedCharts";
import { calculatorPublicApi } from "./calculatorPublicApi";

type SharedReport = components["schemas"]["SharedUserReportItem"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One item of API v2's; null when it doesn't exist, which API v2 says with a
 * 404, or with a 422 for a year that the report doesn't have. Next.js keeps no
 * copy of the answer: a report's run may still be calculating. Throws when
 * API v2 gives any other answer, or none.
 */
async function readItem<Item>(
  path: string,
  query: Record<string, string>,
): Promise<Item | null> {
  const response = await calculatorPublicApi.fetchFromServer(
    { method: "GET", path, query: new URLSearchParams(query) },
    { next: { revalidate: 0 } },
  );
  if (response.status === 404 || response.status === 422) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`GET ${path} answered ${response.status}`);
  }
  const { result } = (await response.json()) as { result: { item: Item } };
  return result.item;
}

/** The base report at one of its runs, for one of its years when given one; null when there is none. */
export async function readReportRun(
  countryId: string,
  reportId: string,
  runId: string,
  year: number | null,
): Promise<V2ReportItem | null> {
  if (!UUID.test(reportId) || !UUID.test(runId)) {
    return null;
  }
  return readItem<V2ReportItem>(`/v2/reports/${reportId}`, {
    country_id: countryId,
    run_id: runId,
    ...(year === null ? {} : { year: String(year) }),
  });
}

export interface LinkedReport {
  /** The saved report's name, which its owner may not have given it. */
  name: string | null;
  report: V2ReportItem;
  /** The run that `report` is read at. */
  runId: string;
}

/**
 * The report that a saved report's link opens: at `runId` when the link names
 * a run that the report has, else at the saved report's current run, as the
 * report's page does. Null for a link that opens no calculated report.
 */
export async function readLinkedReport(
  countryId: string,
  link: string,
  runId: string | null,
  year: number | null,
): Promise<LinkedReport | null> {
  if (!UUID.test(link)) {
    return null;
  }
  const shared = await readItem<SharedReport>(`/v2/shared-reports/${link}`, {
    country_id: countryId,
  });
  if (!shared?.report_id) {
    return null;
  }
  for (const candidate of new Set([runId, shared.current_run_id])) {
    const report =
      candidate &&
      (await readReportRun(countryId, shared.report_id, candidate, year));
    if (report) {
      return { name: shared.name ?? null, report, runId: candidate };
    }
  }
  return null;
}

/** The parts of a picture's address, and of the address of the page it is taken of. */
export interface PicturedChartAddress {
  countryId: string;
  reportId: string;
  runId: string;
  chart: string;
}

/**
 * The chart that a picture's address names, with its report. Null when the
 * report, the run or the chart doesn't exist. Throws when that can't be known
 * yet, because the run hasn't finished or API v2 can't be read.
 */
export async function readPicturedChart({
  countryId,
  reportId,
  runId,
  chart: value,
}: PicturedChartAddress): Promise<{
  countryId: CountryId;
  report: V2ReportItem;
  chart: SharedChart;
} | null> {
  const chart = parseSharedChart(value);
  if (!chart || !isCountryId(countryId)) {
    return null;
  }
  const report = await readReportRun(
    countryId,
    reportId,
    runId,
    sharedChartReportYear(chart),
  );
  if (!report) {
    return null;
  }
  if (report.status !== "succeeded") {
    throw new Error(`Run ${runId} hasn't finished: ${report.status}`);
  }
  return offersSharedChart(report, countryId, chart)
    ? { countryId, report, chart }
    : null;
}
