// A run-time summary as the weekly BigQuery job publishes it, and as the
// server route returns it. The values follow production's November 2026
// weeks; the records start on 2 November 2026 at 13:34 UTC, and the copy
// that ran on 2 December 2026 makes November's weeks and month complete.
import {
  RUN_TIME_REPORT_ROWS,
  type CountryPackageVersions,
  type RunTimePeriod,
  type RunTimeRowId,
  type RunTimesSummary,
  type RunTimeView,
} from "@/lib/runTimes";

export const SUMMARY_FILE_URL =
  "https://storage.example.test/run-times/summary-000000000000.json";
export const GENERATED_AT = "2026-12-02T14:41:12Z";
export const DATA_THROUGH = "2026-12-02T14:40:00Z";
export const FIRST_RECORD_AT = "2026-11-02T13:34:00Z";

export const WEEK_STARTS = [
  "2026-11-02",
  "2026-11-09",
  "2026-11-16",
  "2026-11-23",
] as const;
const MONTH = { start: "2026-11-01", end: "2026-11-30" } as const;
const PY_VERSIONS = [
  { version: "6.19.0", start: "2026-11-02", end: "2026-11-12", partial: true },
  { version: "6.20.0", start: "2026-11-12", end: "2026-11-28", partial: false },
] as const;

type Measures = Pick<
  RunTimePeriod,
  | "runs"
  | "failed_runs"
  | "successful_runs"
  | "min_seconds"
  | "p50_seconds"
  | "p95_seconds"
  | "max_seconds"
>;

// A quiet period: a few runs, too few for a p95.
const FEW_RUNS: Measures = {
  runs: 3,
  failed_runs: 0,
  successful_runs: 3,
  min_seconds: 90.2,
  p50_seconds: 101.4,
  p95_seconds: null,
  max_seconds: 120.8,
};

const NO_RUNS: Measures = {
  runs: 0,
  failed_runs: 0,
  successful_runs: 0,
  min_seconds: null,
  p50_seconds: null,
  p95_seconds: null,
  max_seconds: null,
};

// UK-wide's weeks, oldest first.
export const UK_WIDE_WEEKS: Record<(typeof WEEK_STARTS)[number], Measures> = {
  "2026-11-02": {
    runs: 27,
    failed_runs: 0,
    successful_runs: 27,
    min_seconds: 110.4,
    p50_seconds: 200.2,
    p95_seconds: 450.6,
    max_seconds: 640,
  },
  "2026-11-09": {
    runs: 24,
    failed_runs: 1,
    successful_runs: 23,
    min_seconds: 120,
    p50_seconds: 348.3,
    p95_seconds: 520.9,
    max_seconds: 700.1,
  },
  "2026-11-16": {
    runs: 7,
    failed_runs: 0,
    successful_runs: 7,
    min_seconds: 160,
    p50_seconds: 381,
    p95_seconds: null,
    max_seconds: 590,
  },
  "2026-11-23": {
    runs: 8,
    failed_runs: 0,
    successful_runs: 8,
    min_seconds: 150.2,
    p50_seconds: 405.4,
    p95_seconds: null,
    max_seconds: 610,
  },
};

export const UK_WIDE_MONTH: Measures = {
  runs: 73,
  failed_runs: 1,
  successful_runs: 72,
  min_seconds: 110.4,
  p50_seconds: 330.5,
  p95_seconds: 610.2,
  max_seconds: 700.1,
};

export const UK_WIDE_PY_6_20: Measures = {
  runs: 30,
  failed_runs: 0,
  successful_runs: 30,
  min_seconds: 150,
  p50_seconds: 390,
  p95_seconds: 600,
  max_seconds: 700,
};

// A busy US nationwide week with a run that reached the hour limit.
export const US_NATIONWIDE_SECOND_WEEK: Measures = {
  runs: 40,
  failed_runs: 3,
  successful_runs: 37,
  min_seconds: 150,
  p50_seconds: 210.4,
  p95_seconds: 1850.2,
  max_seconds: 3600,
};

function weekMeasures(
  rowId: RunTimeRowId,
  weekStart: (typeof WEEK_STARTS)[number],
): Measures {
  if (rowId === "uk_wide") return UK_WIDE_WEEKS[weekStart];
  if (rowId === "us_nationwide" && weekStart === "2026-11-09") {
    return US_NATIONWIDE_SECOND_WEEK;
  }
  // Rhode Island had no run in the first week.
  if (rowId === "rhode_island" && weekStart === "2026-11-02") return NO_RUNS;
  return FEW_RUNS;
}

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function period(
  view: RunTimeView,
  rowId: RunTimeRowId,
  dates: { start: string; end: string; pyVersion?: string },
  measures: Measures,
  coveredFrom: string | null,
): RunTimePeriod {
  return {
    view,
    period_start: dates.start,
    period_end: dates.end,
    py_version: dates.pyVersion ?? null,
    row_id: rowId,
    ...measures,
    partial: coveredFrom !== null,
    covered_from: coveredFrom ?? `${dates.start}T00:00:00Z`,
  };
}

// Every summary row, in the order the server route returns them: weeks,
// then the month, then .py versions; by date, then version, then report row.
export function runTimePeriods(): RunTimePeriod[] {
  const weeks = WEEK_STARTS.flatMap((weekStart) =>
    RUN_TIME_REPORT_ROWS.map((row) =>
      period(
        "week",
        row.id,
        { start: weekStart, end: addDays(weekStart, 6) },
        weekMeasures(row.id, weekStart),
        weekStart === WEEK_STARTS[0] ? FIRST_RECORD_AT : null,
      ),
    ),
  );
  const months = RUN_TIME_REPORT_ROWS.map((row) =>
    period(
      "month",
      row.id,
      MONTH,
      row.id === "uk_wide" ? UK_WIDE_MONTH : FEW_RUNS,
      FIRST_RECORD_AT,
    ),
  );
  const versions = PY_VERSIONS.flatMap((pyVersion) =>
    RUN_TIME_REPORT_ROWS.map((row) => {
      const versionPeriod = period(
        "py_version",
        row.id,
        {
          start: pyVersion.start,
          end: pyVersion.end,
          pyVersion: pyVersion.version,
        },
        row.id === "uk_wide" && pyVersion.version === "6.20.0"
          ? UK_WIDE_PY_6_20
          : FEW_RUNS,
        null,
      );
      // A version's rows cover it from its first record.
      return {
        ...versionPeriod,
        partial: pyVersion.partial,
        covered_from:
          pyVersion.version === "6.19.0"
            ? FIRST_RECORD_AT
            : `${pyVersion.start}T08:12:00Z`,
      };
    }),
  );
  return [...weeks, ...months, ...versions];
}

// The summary as it is read from the published file; the server route adds
// PACKAGE_VERSIONS to it.
export function runTimesSummary(): RunTimesSummary {
  return {
    generated_at: GENERATED_AT,
    data_through: DATA_THROUGH,
    periods: runTimePeriods(),
  };
}

// PyPI's metadata address for a .py release.
export function pypiReleaseUrl(pyVersion: string): string {
  return `https://pypi.org/pypi/policyengine/${pyVersion}/json`;
}

// The policyengine packages' entries of `requires_dist` in PyPI's metadata
// for .py 6.28.10.
export const PY_6_28_10_REQUIRES_DIST = [
  'policyengine-core==3.49.22; extra == "models"',
  'policyengine-us==2.177.3; extra == "models"',
  'policyengine-uk==3.12.3; extra == "models"',
  'policyengine-core==3.49.22; extra == "uk"',
  'policyengine-uk==3.12.3; extra == "uk"',
  'policyengine-core==3.49.22; extra == "us"',
  'policyengine-us==2.177.3; extra == "us"',
];

// PyPI's answer for .py 6.20.0, the summary's newer version: what the
// loader reads of it. PyPI has no answer for 6.19.0 in these tests.
export const PY_6_20_0_RELEASE = {
  info: {
    requires_dist: [
      "pydantic>=2.0",
      'policyengine-uk==2.174.1; extra == "uk"',
      'policyengine-us==2.2.2; extra == "us"',
    ],
  },
};

// The package versions the route adds to the summary from those answers.
export const PACKAGE_VERSIONS: Record<string, CountryPackageVersions> = {
  "6.19.0": { us: null, uk: null },
  "6.20.0": { us: "2.2.2", uk: "2.174.1" },
};

// The published file: one JSON document whose rows carry the copy's run
// time, in no fixed order (here reversed). BigQuery's JSON export writes
// INT64 counts as strings, which `countsAsStrings` reproduces.
export function summaryFile({
  countsAsStrings = false,
}: { countsAsStrings?: boolean } = {}): {
  generated_at: string;
  rows: Record<string, unknown>[];
} {
  const count = (value: number) => (countsAsStrings ? String(value) : value);
  return {
    generated_at: GENERATED_AT,
    rows: runTimePeriods()
      .reverse()
      .map((summaryRow) => ({
        ...summaryRow,
        runs: count(summaryRow.runs),
        failed_runs: count(summaryRow.failed_runs),
        successful_runs: count(summaryRow.successful_runs),
        data_through: DATA_THROUGH,
      })),
  };
}
