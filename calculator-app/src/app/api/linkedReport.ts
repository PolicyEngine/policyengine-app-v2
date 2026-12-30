// Reads a report for the tags of a chart's link and for the picture those
// tags name: what anyone holding the link can read, with no user's credential.
//
// Not a route: Next.js serves only route.ts files in this directory.

import type { components } from "@/api/publicApi/schema";
import { UUID_PATTERN } from "@/api/v2Associations";
import type { V2ReportItem } from "@/api/v2Reports";
import { isCountryId, type CountryId } from "@/libs/countries";
import {
  offersSharedChart,
  parseSharedChart,
  sharedChartReportYear,
  sharedChartVariable,
  type SharedChart,
} from "@/libs/flagship/sharedCharts";
import { HOUSEHOLD_VARIATION_VARIABLES } from "@/libs/flagship/householdTabVariables";
import { calculatorPublicApi } from "./calculatorPublicApi";

type SharedReport = components["schemas"]["SharedUserReportItem"];
type VariablePage =
  components["schemas"]["MetadataPageResult_MetadataVariable_"];

/** The most variables API v2 gives in one answer. */
const VARIABLES_PER_PAGE = 500;

/**
 * API v2's `result`; null when what the address names doesn't exist, which
 * API v2 says with a 404, or with a 422 for a year that the report doesn't
 * have. Next.js keeps no copy of the answer: a report's run may still be
 * calculating. Throws when API v2 gives any other answer, or none.
 */
async function readResult<Result>(
  path: string,
  query: Record<string, string>,
): Promise<Result | null> {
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
  return ((await response.json()) as { result: Result }).result;
}

const readItem = async <Item>(path: string, query: Record<string, string>) =>
  (await readResult<{ item: Item }>(path, query))?.item ?? null;

/** Whether the model that the report's run used has this variable. */
async function modelHasVariable(
  countryId: string,
  report: V2ReportItem,
  variable: string,
): Promise<boolean> {
  const version = report.run?.policyengine_version;
  let page: VariablePage | null = null;
  let offset = 0;
  do {
    page = await readResult<VariablePage>("/v2/variables", {
      country_id: countryId,
      // Any part of a name, label or description, so the name is looked for below.
      search: variable,
      limit: String(VARIABLES_PER_PAGE),
      offset: String(offset),
      ...(version ? { policyengine_version: version } : {}),
    });
    if (page?.items.some(({ name }) => name === variable)) {
      return true;
    }
    offset += VARIABLES_PER_PAGE;
  } while (page?.has_more);
  return false;
}

/** The base report at one of its runs, for one of its years when given one; null when there is none. */
export async function readReportRun(
  countryId: string,
  reportId: string,
  runId: string,
  year: number | null,
): Promise<V2ReportItem | null> {
  if (!UUID_PATTERN.test(reportId) || !UUID_PATTERN.test(runId)) {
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
  if (!UUID_PATTERN.test(link)) {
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

/**
 * Whether the report has this chart (`offersSharedChart`), and the model the
 * variable that it shows, which is looked up only when a reader picked it.
 */
export async function hasSharedChart(
  report: V2ReportItem,
  countryId: string,
  chart: SharedChart,
): Promise<boolean> {
  if (!offersSharedChart(report, countryId, chart)) {
    return false;
  }
  const variable = sharedChartVariable(chart);
  return (
    variable === null ||
    HOUSEHOLD_VARIATION_VARIABLES.includes(variable) ||
    modelHasVariable(countryId, report, variable)
  );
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
  // `chartPicturePath` has the IDs in lower case. Another spelling would be a second copy.
  const isOwnAddress =
    `${reportId}${runId}` === `${reportId}${runId}`.toLowerCase();
  if (!chart || !isCountryId(countryId) || !isOwnAddress) {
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
  return (await hasSharedChart(report, countryId, chart))
    ? { countryId, report, chart }
    : null;
}
