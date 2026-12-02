// Run times of API v1's simulation workers, for the developer tools' Run
// times page. A weekly BigQuery job writes a public summary file; the
// website's server route reads it from the address in RUN_TIMES_SUMMARY_URL.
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

// Stand-in until the change: reads nothing.
export function parseRunTimesSummary(_body: unknown): RunTimesSummary {
  return { generated_at: null, data_through: null, periods: [] };
}

// Stand-in until the change: reads nothing.
export async function loadRunTimesSummary(
  _url: string,
  _fetchImpl: FetchLike,
  _revalidate: number,
): Promise<RunTimesSummary> {
  return { generated_at: null, data_through: null, periods: [] };
}

// Stand-in until the change: groups nothing.
export function seriesForView(
  _summary: RunTimesSummary,
  _view: RunTimeView,
): RunTimeRowSeries[] {
  return [];
}
