// Run times of API v1's and then API v2's simulation workers, for the
// developer tools' Run times page. A weekly BigQuery job writes a public
// summary file; the website's server route reads it from the address in
// RUN_TIMES_SUMMARY_URL.
// Isomorphic types; the loader takes an injected `fetch` so it can be tested
// without the network.

// The environment variable holding the summary file's address. The Vercel
// project's environment variables provide it; only the server route reads it.
export const RUN_TIMES_SUMMARY_URL_ENV = "RUN_TIMES_SUMMARY_URL";

export const RUN_TIME_VIEWS = ["week", "month", "py_version"] as const;
export type RunTimeView = (typeof RUN_TIME_VIEWS)[number];

export const RUN_TIME_ROW_IDS = [
  "uk_wide",
  "uk_local_areas",
  "us_nationwide",
  "california",
  "utah",
  "rhode_island",
] as const;
export type RunTimeRowId = (typeof RUN_TIME_ROW_IDS)[number];

// The API that served production reports in a period: API v1 before API v2
// took over, API v2 after it, or both in the period that holds the switch.
export const RUN_TIME_PERIOD_APIS = ["v1", "v2", "both"] as const;
export type RunTimePeriodApi = (typeof RUN_TIME_PERIOD_APIS)[number];

export type RunTimeCountry = "uk" | "us";

export interface RunTimeReportRow {
  id: RunTimeRowId;
  label: string;
  country: RunTimeCountry;
}

// The six report rows, in the order the page shows them.
export const RUN_TIME_REPORT_ROWS: readonly RunTimeReportRow[] = [
  { id: "uk_wide", label: "UK-wide", country: "uk" },
  { id: "uk_local_areas", label: "UK-wide local areas", country: "uk" },
  { id: "us_nationwide", label: "US nationwide", country: "us" },
  { id: "california", label: "California", country: "us" },
  { id: "utah", label: "Utah", country: "us" },
  { id: "rhode_island", label: "Rhode Island", country: "us" },
];

// One summary row: a report row's runs in one week, month or .py version.
export interface RunTimePeriod {
  view: RunTimeView;
  // A week's Monday or a month's first day; for a .py version, the date of
  // its first record (YYYY-MM-DD).
  period_start: string;
  period_end: string;
  py_version: string | null;
  row_id: RunTimeRowId;
  // Whose runs the period counts.
  api: RunTimePeriodApi;
  runs: number;
  failed_runs: number;
  successful_runs: number;
  min_seconds: number | null;
  p50_seconds: number | null;
  // Blank below 20 timed runs.
  p95_seconds: number | null;
  max_seconds: number | null;
  // The period began before the records start.
  partial: boolean;
  // Where the period's data starts, as an ISO 8601 time in UTC.
  covered_from: string | null;
}

// What the server route returns.
export interface RunTimesSummary {
  generated_at: string | null;
  // The data is complete up to this time (ISO 8601, UTC).
  data_through: string | null;
  periods: RunTimePeriod[];
}

// One report row's periods in one view, oldest first.
export interface RunTimeRowSeries {
  row: RunTimeReportRow;
  periods: RunTimePeriod[];
}

export class RunTimesSummaryError extends Error {}

export type FetchLike = (
  input: string,
  init?: RequestInit & { next?: { revalidate?: number } },
) => Promise<Response>;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRunTimeView(value: unknown): value is RunTimeView {
  return (RUN_TIME_VIEWS as readonly unknown[]).includes(value);
}

function isRunTimeRowId(value: unknown): value is RunTimeRowId {
  return (RUN_TIME_ROW_IDS as readonly unknown[]).includes(value);
}

function isRunTimePeriodApi(value: unknown): value is RunTimePeriodApi {
  return (RUN_TIME_PERIOD_APIS as readonly unknown[]).includes(value);
}

function refuse(field: string, value: unknown): never {
  throw new RunTimesSummaryError(
    `The run-time summary's ${field} is not valid: ${JSON.stringify(value)}`,
  );
}

// BigQuery's JSON export writes INT64 values as strings, so a number may
// arrive as "5" as well as 5.
function readNumber(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return null;
}

function readCount(value: unknown, field: string): number {
  const count = readNumber(value);
  if (count === null || !Number.isInteger(count) || count < 0) {
    refuse(field, value);
  }
  return count;
}

function readSeconds(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null;
  const seconds = readNumber(value);
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    refuse(field, value);
  }
  return seconds;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// A calendar date that exists: 2026-13-01 and 2026-02-30 are refused.
function readDate(value: unknown, field: string): string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    refuse(field, value);
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    refuse(field, value);
  }
  return value;
}

function readTime(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    refuse(field, value);
  }
  return value;
}

// A row is an object, or an object written as a JSON string: BigQuery's
// JSON export may write the elements of an array of JSON values that way.
function readRow(value: unknown): Record<string, unknown> {
  if (isRecord(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      if (isRecord(parsed)) return parsed;
    } catch {
      // Refused below.
    }
  }
  return refuse("row", value);
}

// What identifies a summary row: a week or month by its start date, a .py
// version by the version itself.
function periodKey(runTimePeriod: RunTimePeriod): string {
  const periodId =
    runTimePeriod.view === "py_version"
      ? (runTimePeriod.py_version ?? "")
      : runTimePeriod.period_start;
  return [runTimePeriod.view, periodId, runTimePeriod.row_id].join("|");
}

const VIEW_ORDER: Record<RunTimeView, number> = {
  week: 0,
  month: 1,
  py_version: 2,
};

const ROW_ORDER = new Map(
  RUN_TIME_REPORT_ROWS.map((row, index) => [row.id, index]),
);

// Compares .py versions part by part, so 6.9.0 comes before 6.10.0.
function comparePyVersions(first: string | null, second: string | null) {
  return (first ?? "").localeCompare(second ?? "", "en", { numeric: true });
}

// By date, then .py version: a .py version's date is its first record's.
function comparePeriodsInView(first: RunTimePeriod, second: RunTimePeriod) {
  return (
    first.period_start.localeCompare(second.period_start) ||
    comparePyVersions(first.py_version, second.py_version)
  );
}

function comparePeriods(first: RunTimePeriod, second: RunTimePeriod) {
  return (
    VIEW_ORDER[first.view] - VIEW_ORDER[second.view] ||
    comparePeriodsInView(first, second) ||
    (ROW_ORDER.get(first.row_id) ?? 0) - (ROW_ORDER.get(second.row_id) ?? 0)
  );
}

function readPeriod(summaryRow: Record<string, unknown>, view: RunTimeView) {
  const pyVersion =
    view === "py_version"
      ? typeof summaryRow.py_version === "string" &&
        summaryRow.py_version !== ""
        ? summaryRow.py_version
        : refuse("py_version", summaryRow.py_version)
      : null;
  const partial = summaryRow.partial ?? false;
  if (typeof partial !== "boolean") refuse("partial", partial);
  // Files published before the summary named the API hold API v1's runs only.
  const api = summaryRow.api ?? "v1";
  if (!isRunTimePeriodApi(api)) refuse("api", api);
  return {
    view,
    period_start: readDate(summaryRow.period_start, "period_start"),
    period_end: readDate(summaryRow.period_end, "period_end"),
    py_version: pyVersion,
    row_id: summaryRow.row_id as RunTimeRowId,
    api,
    runs: readCount(summaryRow.runs, "runs"),
    failed_runs: readCount(summaryRow.failed_runs, "failed_runs"),
    successful_runs: readCount(summaryRow.successful_runs, "successful_runs"),
    min_seconds: readSeconds(summaryRow.min_seconds, "min_seconds"),
    p50_seconds: readSeconds(summaryRow.p50_seconds, "p50_seconds"),
    p95_seconds: readSeconds(summaryRow.p95_seconds, "p95_seconds"),
    max_seconds: readSeconds(summaryRow.max_seconds, "max_seconds"),
    partial,
    covered_from: readTime(summaryRow.covered_from, "covered_from"),
  };
}

// Reads the published file, `{"generated_at": ..., "rows": [...]}`, whose
// rows are the summary query's rows (website/bigquery/run-times/README.md
// lists their columns), as objects or as JSON strings. Rows of a view or
// report row this page doesn't know are left out; a malformed or repeated
// row refuses the whole file, so the page never shows figures it can't
// vouch for.
export function parseRunTimesSummary(body: unknown): RunTimesSummary {
  if (!isRecord(body) || !Array.isArray(body.rows)) {
    throw new RunTimesSummaryError(
      "The run-time summary is not a document with a list of rows",
    );
  }
  const periods: RunTimePeriod[] = [];
  const seen = new Set<string>();
  let dataThrough: string | null = null;
  for (const rowValue of body.rows) {
    const summaryRow = readRow(rowValue);
    if (!isRunTimeView(summaryRow.view)) continue;
    if (!isRunTimeRowId(summaryRow.row_id)) continue;
    const runTimePeriod = readPeriod(summaryRow, summaryRow.view);
    const key = periodKey(runTimePeriod);
    if (seen.has(key)) refuse("row (repeated)", summaryRow);
    seen.add(key);
    periods.push(runTimePeriod);
    // The same on every row: the latest copy's run time.
    const rowDataThrough = readTime(summaryRow.data_through, "data_through");
    if (
      rowDataThrough !== null &&
      (dataThrough === null ||
        Date.parse(rowDataThrough) > Date.parse(dataThrough))
    ) {
      dataThrough = rowDataThrough;
    }
  }
  periods.sort(comparePeriods);
  return {
    generated_at: readTime(body.generated_at, "generated_at"),
    data_through: dataThrough,
    periods,
  };
}

export async function loadRunTimesSummary(
  url: string,
  fetchImpl: FetchLike,
  revalidate: number,
): Promise<RunTimesSummary> {
  const response = await fetchImpl(url, { next: { revalidate } });
  if (!response.ok) {
    throw new Error(`The run-time summary answered ${response.status}`);
  }
  return parseRunTimesSummary(await response.json());
}

// The six report rows in page order, each with its periods in one view,
// oldest first.
export function seriesForView(
  summary: RunTimesSummary,
  view: RunTimeView,
): RunTimeRowSeries[] {
  return RUN_TIME_REPORT_ROWS.map((row) => ({
    row,
    periods: summary.periods
      .filter(
        (runTimePeriod) =>
          runTimePeriod.view === view && runTimePeriod.row_id === row.id,
      )
      .sort(comparePeriodsInView),
  }));
}

// Where a row's periods show API v2 taking over production reports: the period
// that holds both APIs' runs, or else API v2's first period right after one of
// API v1's. For .py versions, which are ordered by their first record, that is
// the first version that served production reports on API v2; when two
// versions hold both APIs' runs, the older one, since the summary doesn't say
// which of them API v2 ran first. Null when the periods don't show the switch.
export function apiV2SwitchPeriodIndex(
  periods: readonly RunTimePeriod[],
): number | null {
  const switchIndex = periods.findIndex(
    (runTimePeriod, periodIndex) =>
      runTimePeriod.api === "both" ||
      (runTimePeriod.api === "v2" && periods[periodIndex - 1]?.api === "v1"),
  );
  return switchIndex === -1 ? null : switchIndex;
}
