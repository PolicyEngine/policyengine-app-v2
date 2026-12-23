// @vitest-environment node
import { beforeAll, describe, expect, test } from "vitest";

import {
  BIGQUERY_TEST_PROJECT,
  type BigQueryRow,
  fillPlaceholder,
  readRunTimesFile,
  runBigQuery,
  withApiV2SwitchTime,
} from "../helpers/bigQuery";
import {
  FIRST_COPY_RAN_AT,
  apiV2ReportRunRow,
  runsTableRow,
  runsTableSubquery,
  type RunsTableRow,
  sentStraightToGateway,
} from "../helpers/runTimesFixtures";

// Runs website/bigquery/run-times/summary.sql on BigQuery over fixture rows of
// the runs table. Skipped unless RUN_TIMES_BIGQUERY_PROJECT names a project to
// run the query in (see website/bigquery/run-times/README.md).

const TABLE_FIRST_RECORD_AT = "2026-11-02T13:32:00Z";
const REPORT_ROW_IDS = [
  "uk_wide",
  "uk_local_areas",
  "us_nationwide",
  "california",
  "utah",
  "rhode_island",
];
// A switch to API v2 after every record of the first two tables, so their
// rows count API v1's calls only.
const API_V2_SWITCHED_AFTER_THE_RECORDS = "2027-01-04T00:00:00Z";

function usNationwide(changes: Partial<RunsTableRow>): RunsTableRow {
  return runsTableRow({ country: "us", region: "us", ...changes });
}

function california(changes: Partial<RunsTableRow>): RunsTableRow {
  return runsTableRow({ country: "us", region: "state/ca", ...changes });
}

const TWENTY_US_NATIONWIDE_RUNS = Array.from({ length: 20 }, (_, index) =>
  usNationwide({
    finishedAt: `2026-11-23T${String(index).padStart(2, "0")}:30:00Z`,
    durationSeconds: (index + 1) * 10,
    pyVersion: "6.20.0",
    segmented: index === 0 ? true : null,
    attributes:
      index === 0 ? { job_attempts: 1, segmented: true } : { job_attempts: 1 },
  }),
);

const FIXTURE_ROWS: RunsTableRow[] = [
  // The table's first record, in the week of Monday 2 November.
  runsTableRow({
    finishedAt: TABLE_FIRST_RECORD_AT,
    durationSeconds: 900,
    pyVersion: "6.12.0",
  }),
  // UK-wide, week of 9 November: four successful runs and one failed run.
  runsTableRow({ finishedAt: "2026-11-09T10:00:00Z", durationSeconds: 100 }),
  runsTableRow({ finishedAt: "2026-11-10T10:00:00Z", durationSeconds: 200 }),
  runsTableRow({ finishedAt: "2026-11-11T10:00:00Z", durationSeconds: 300 }),
  runsTableRow({ finishedAt: "2026-11-12T10:00:00Z", durationSeconds: 400 }),
  runsTableRow({
    finishedAt: "2026-11-13T10:00:00Z",
    durationSeconds: 50,
    outcome: "error",
  }),
  // UK-wide, week of 23 November.
  runsTableRow({
    finishedAt: "2026-11-24T10:00:00Z",
    durationSeconds: 1000,
    pyVersion: "6.20.0",
  }),
  // UK-wide, week of 16 November: a call preempted once, then successful.
  runsTableRow({
    callId: "fc-preempted-then-successful",
    finishedAt: "2026-11-17T10:00:00Z",
    durationSeconds: 80,
    outcome: "interrupted",
    pyVersion: "6.17.1",
    attributes: { job_attempts: 1 },
  }),
  runsTableRow({
    callId: "fc-preempted-then-successful",
    finishedAt: "2026-11-17T10:10:00Z",
    durationSeconds: 240,
    pyVersion: "6.17.1",
    attributes: { job_attempts: 2 },
  }),
  // US nationwide, week of 16 November: a call preempted, then failed.
  usNationwide({
    callId: "fc-preempted-then-failed",
    finishedAt: "2026-11-18T10:00:00Z",
    durationSeconds: 600,
    outcome: "interrupted",
    pyVersion: "6.17.1",
    attributes: { job_attempts: 1 },
  }),
  usNationwide({
    callId: "fc-preempted-then-failed",
    finishedAt: "2026-11-18T11:10:00Z",
    durationSeconds: 3600,
    outcome: "error",
    pyVersion: "6.17.1",
    attributes: { job_attempts: 2 },
  }),
  // US nationwide, week of 23 November: twenty successful runs, and one
  // per-year run of a multi-year report, whose request says segmented: false
  // and which isn't counted.
  ...TWENTY_US_NATIONWIDE_RUNS,
  usNationwide({
    finishedAt: "2026-11-24T12:00:00Z",
    durationSeconds: 500,
    segmented: false,
    pyVersion: "6.20.0",
    attributes: { job_attempts: 1, segmented: false },
  }),
  // US nationwide, week of 30 November: two ordinary requests the worker ran
  // as one process (here because they asked for cliffs). The first has no
  // segmented flag, as before 1 December 2026, though the copy's segmented
  // column says false. The second is from after the gateway began sending
  // segmented: false on such requests; like every call the gateway starts, it
  // records its queue time.
  usNationwide({
    finishedAt: "2026-12-01T10:00:00Z",
    durationSeconds: 700,
    segmented: false,
    pyVersion: "6.20.4",
    attributes: {
      job_attempts: 1,
      include_cliffs: true,
      national_execution: "monolithic",
    },
  }),
  usNationwide({
    finishedAt: "2026-12-02T10:00:00Z",
    durationSeconds: 800,
    segmented: false,
    pyVersion: "6.20.4",
    attributes: {
      job_attempts: 1,
      include_cliffs: true,
      national_execution: "monolithic",
      segmented: false,
      job_queue_seconds: 4.2,
    },
  }),
  // US nationwide, week of 30 November: one year of a multi-year report that
  // runs in segments, so its request doesn't say segmented: false. The
  // budget-window batch sets its report_type to budget_window_year, so it
  // isn't counted.
  usNationwide({
    finishedAt: "2026-12-02T11:00:00Z",
    durationSeconds: 900,
    segmented: true,
    pyVersion: "6.20.4",
    attributes: {
      job_attempts: 1,
      segmented: true,
      report_type: "budget_window_year",
    },
  }),
  // Rhode Island, week of 16 November: a call whose request says segmented:
  // false and that recorded no queue time, but whose record says
  // report_type: single_year, so it is counted.
  usNationwide({
    region: "state/ri",
    finishedAt: "2026-11-17T10:00:00Z",
    durationSeconds: 40,
    segmented: false,
    attributes: {
      job_attempts: 1,
      segmented: false,
      report_type: "single_year",
    },
  }),
  // California, week of 30 November: a call that failed before the worker
  // recorded its simulation year; its request's time period stands in.
  california({
    finishedAt: "2026-12-03T10:00:00Z",
    durationSeconds: 5,
    outcome: "error",
    simulationYear: null,
    attributes: { job_attempts: 1, time_period: "2026" },
  }),
  // Another such call, whose request was for 2030: not counted.
  california({
    finishedAt: "2026-12-03T11:00:00Z",
    durationSeconds: 5,
    outcome: "error",
    simulationYear: null,
    attributes: { job_attempts: 1, time_period: "2030" },
  }),
  // UK-wide, week of 30 November: a request sent straight to the simulation
  // gateway (as its release check on each deploy does), not by API v1.
  sentStraightToGateway(
    runsTableRow({ finishedAt: "2026-12-01T09:00:00Z", durationSeconds: 150 }),
  ),
  // California, week of 9 November: years 2026 and 2027 are counted, 2025 and
  // 2028 aren't.
  california({ finishedAt: "2026-11-10T09:00:00Z", durationSeconds: 60 }),
  california({
    finishedAt: "2026-11-10T09:10:00Z",
    durationSeconds: 70,
    simulationYear: 2027,
  }),
  california({
    finishedAt: "2026-11-10T09:20:00Z",
    durationSeconds: 80,
    simulationYear: 2028,
  }),
  california({
    finishedAt: "2026-11-10T09:30:00Z",
    durationSeconds: 90,
    simulationYear: 2025,
  }),
  // UK local areas, week of 9 November.
  runsTableRow({
    finishedAt: "2026-11-10T11:00:00Z",
    durationSeconds: 500,
    breakdown: "local_areas",
  }),
  // Not counted in any row: a household run and another state.
  runsTableRow({ finishedAt: "2026-11-10T12:00:00Z", scope: "household" }),
  runsTableRow({
    finishedAt: "2026-11-10T13:00:00Z",
    country: "us",
    region: "state/ny",
  }),
  // A UK-wide report run of API v2, week of 30 November, made before API v2
  // began serving production reports: no row counts it.
  apiV2ReportRunRow("report-run-uk-wide", {
    finishedAt: "2026-12-01T14:00:00Z",
    durationSeconds: 250,
  }),
  // Utah, week of 30 November, the last week the first copy completes.
  runsTableRow({
    finishedAt: "2026-12-02T10:00:00Z",
    durationSeconds: 45,
    country: "us",
    region: "state/ut",
    pyVersion: "6.20.0",
  }),
  // UK-wide, week of 7 December, which was still running at the copy.
  runsTableRow({
    finishedAt: "2026-12-07T01:00:00Z",
    durationSeconds: 333,
    pyVersion: "6.20.4",
  }),
];

// Calls counted in the weekly view: 1 + 5 + 1 (UK-wide) + 1 + 20 + 2 (US
// nationwide) + 2 + 1 (California) + 1 (UK local areas) + 1 (UK-wide, 23
// November) + 1 (Utah) + 1 (Rhode Island).
const CALLS_COUNTED_IN_COMPLETE_WEEKS = 37;

// summary.sql over `rows`, with API v2 taking over production reports at
// `apiV2SwitchedAt`.
function summarySql(rows: RunsTableRow[], apiV2SwitchedAt: string): string {
  return withApiV2SwitchTime(
    fillPlaceholder(
      readRunTimesFile("summary.sql"),
      "`{{run_table}}`",
      runsTableSubquery(rows),
    ),
    apiV2SwitchedAt,
  );
}

function rowsOfView(rows: BigQueryRow[], view: string): BigQueryRow[] {
  return rows.filter((row) => row.view === view);
}

function totalRuns(rows: BigQueryRow[]): number {
  return rows.reduce((total, row) => total + Number(row.runs), 0);
}

// The report rows of each week in a view, by week.
function rowIdsByWeek(rows: BigQueryRow[]): Record<string, string[]> {
  const rowIds: Record<string, string[]> = {};
  for (const row of rowsOfView(rows, "week")) {
    const weekStart = row.period_start ?? "";
    rowIds[weekStart] = [...(rowIds[weekStart] ?? []), row.row_id ?? ""].sort();
  }
  return rowIds;
}

function periodRow(
  rows: BigQueryRow[],
  view: string,
  periodStart: string,
  rowId: string,
): BigQueryRow | undefined {
  return rows.find(
    (row) =>
      row.view === view &&
      row.period_start === periodStart &&
      row.row_id === rowId,
  );
}

function versionRow(
  rows: BigQueryRow[],
  pyVersion: string,
  rowId: string,
): BigQueryRow | undefined {
  return rows.find(
    (row) =>
      row.view === "py_version" &&
      row.py_version === pyVersion &&
      row.row_id === rowId,
  );
}

function measures(row: BigQueryRow | undefined) {
  return {
    runs: row?.runs,
    failed_runs: row?.failed_runs,
    successful_runs: row?.successful_runs,
    min_seconds: row?.min_seconds,
    p50_seconds: row?.p50_seconds,
    p95_seconds: row?.p95_seconds,
    max_seconds: row?.max_seconds,
  };
}

describe.skipIf(!BIGQUERY_TEST_PROJECT)("run-times summary query", () => {
  let summaryRows: BigQueryRow[] = [];

  beforeAll(() => {
    summaryRows = runBigQuery(
      summarySql(FIXTURE_ROWS, API_V2_SWITCHED_AFTER_THE_RECORDS),
    );
  }, 120_000);

  test("given successful and failed runs in a complete week then the week counts both and times the successful ones", () => {
    expect(
      measures(periodRow(summaryRows, "week", "2026-11-09", "uk_wide")),
    ).toEqual({
      runs: "5",
      failed_runs: "1",
      successful_runs: "4",
      min_seconds: "100.0",
      p50_seconds: "250.0",
      p95_seconds: null,
      max_seconds: "400.0",
    });
  });

  test("given 20 successful runs then the week gives their 95th percentile", () => {
    expect(
      measures(periodRow(summaryRows, "week", "2026-11-23", "us_nationwide")),
    ).toEqual({
      runs: "20",
      failed_runs: "0",
      successful_runs: "20",
      min_seconds: "10.0",
      p50_seconds: "105.0",
      p95_seconds: "190.5",
      max_seconds: "200.0",
    });
  });

  test("given a call preempted and then successful then it counts once with its last attempt's time", () => {
    expect(
      measures(periodRow(summaryRows, "week", "2026-11-16", "uk_wide")),
    ).toEqual({
      runs: "1",
      failed_runs: "0",
      successful_runs: "1",
      min_seconds: "240.0",
      p50_seconds: "240.0",
      p95_seconds: null,
      max_seconds: "240.0",
    });
  });

  test("given a call whose last attempt failed then it counts once as a failed run", () => {
    expect(
      measures(periodRow(summaryRows, "week", "2026-11-16", "us_nationwide")),
    ).toEqual({
      runs: "1",
      failed_runs: "1",
      successful_runs: "0",
      min_seconds: null,
      p50_seconds: null,
      p95_seconds: null,
      max_seconds: null,
    });
  });

  test("given US nationwide calls run as one process then they are counted, whether or not the gateway sent segmented: false", () => {
    expect(
      measures(periodRow(summaryRows, "week", "2026-11-30", "us_nationwide")),
    ).toEqual({
      runs: "2",
      failed_runs: "0",
      successful_runs: "2",
      min_seconds: "700.0",
      p50_seconds: "750.0",
      p95_seconds: null,
      max_seconds: "800.0",
    });
  });

  test("given a year of a multi-year report with report_type budget_window_year that runs in segments then no row counts it", () => {
    expect(
      periodRow(summaryRows, "week", "2026-11-30", "us_nationwide")?.runs,
    ).toBe("2");
  });

  test("given a call with report_type single_year then it is counted, even with segmented: false and no queue time", () => {
    expect(
      periodRow(summaryRows, "week", "2026-11-16", "rhode_island")?.runs,
    ).toBe("1");
  });

  test("given a request sent straight to the simulation gateway, not by API v1, then no row counts it", () => {
    expect(periodRow(summaryRows, "week", "2026-11-30", "uk_wide")?.runs).toBe(
      "0",
    );
  });

  test("given calls that failed before recording their simulation year then their requests' time periods decide whether they count", () => {
    expect(
      measures(periodRow(summaryRows, "week", "2026-11-30", "california")),
    ).toEqual({
      runs: "1",
      failed_runs: "1",
      successful_runs: "0",
      min_seconds: null,
      p50_seconds: null,
      p95_seconds: null,
      max_seconds: null,
    });
  });

  test("given simulation years other than the finish year and the next then those runs are left out", () => {
    expect(
      measures(periodRow(summaryRows, "week", "2026-11-09", "california")),
    ).toEqual({
      runs: "2",
      failed_runs: "0",
      successful_runs: "2",
      min_seconds: "60.0",
      p50_seconds: "65.0",
      p95_seconds: null,
      max_seconds: "70.0",
    });
  });

  test("given a UK local-area run then only the local-areas row counts it", () => {
    expect(
      periodRow(summaryRows, "week", "2026-11-09", "uk_local_areas")?.runs,
    ).toBe("1");
  });

  test("given per-year runs of multi-year reports, household runs and other regions then no row counts them", () => {
    expect(totalRuns(rowsOfView(summaryRows, "week"))).toBe(
      CALLS_COUNTED_IN_COMPLETE_WEEKS,
    );
  });

  test("given an API v2 report run before API v2 began serving production reports then no row counts it", () => {
    expect(periodRow(summaryRows, "week", "2026-11-30", "uk_wide")?.runs).toBe(
      "0",
    );
    expect(new Set(summaryRows.map((row) => row.row_id))).toEqual(
      new Set(REPORT_ROW_IDS),
    );
  });

  test("given any output row then it has the summary's columns and none naming an API", () => {
    expect(summaryRows.length).toBeGreaterThan(0);
    for (const row of summaryRows) {
      expect(Object.keys(row).sort()).toEqual(
        [
          "view",
          "period_start",
          "period_end",
          "py_version",
          "row_id",
          "runs",
          "failed_runs",
          "successful_runs",
          "min_seconds",
          "p50_seconds",
          "p95_seconds",
          "max_seconds",
          "partial",
          "covered_from",
          "data_through",
        ].sort(),
      );
    }
  });

  test("given a week with no runs then its row shows no runs and blank times", () => {
    expect(
      measures(periodRow(summaryRows, "week", "2026-11-09", "rhode_island")),
    ).toEqual({
      runs: "0",
      failed_runs: "0",
      successful_runs: "0",
      min_seconds: null,
      p50_seconds: null,
      p95_seconds: null,
      max_seconds: null,
    });
  });

  test("given the complete weeks then each has one row per report row", () => {
    const reportRowIds = [...REPORT_ROW_IDS].sort();
    expect(rowIdsByWeek(summaryRows)).toEqual({
      "2026-11-02": reportRowIds,
      "2026-11-09": reportRowIds,
      "2026-11-16": reportRowIds,
      "2026-11-23": reportRowIds,
      "2026-11-30": reportRowIds,
    });
  });

  test("given the week of the table's first record then it is marked partial from that record", () => {
    const firstWeek = periodRow(summaryRows, "week", "2026-11-02", "uk_wide");
    const secondWeek = periodRow(summaryRows, "week", "2026-11-09", "uk_wide");
    expect([firstWeek?.partial, firstWeek?.covered_from]).toEqual([
      "true",
      TABLE_FIRST_RECORD_AT,
    ]);
    expect([secondWeek?.partial, secondWeek?.covered_from]).toEqual([
      "false",
      "2026-11-09T00:00:00Z",
    ]);
  });

  test("given the latest copy ran during a week then that week is left out and the week before it is kept", () => {
    expect(
      periodRow(summaryRows, "week", "2026-12-07", "uk_wide"),
    ).toBeUndefined();
    expect(
      periodRow(summaryRows, "week", "2026-11-30", "utah")?.period_end,
    ).toBe("2026-12-06");
    expect(periodRow(summaryRows, "week", "2026-11-30", "utah")?.runs).toBe(
      "1",
    );
  });

  test("given a month begun before the table's first record then it is marked partial, and the month of the latest copy is left out", () => {
    const monthStarts = [
      ...new Set(
        rowsOfView(summaryRows, "month").map((row) => row.period_start),
      ),
    ];
    const november = periodRow(summaryRows, "month", "2026-11-01", "uk_wide");
    expect(monthStarts).toEqual(["2026-11-01"]);
    expect([
      november?.period_end,
      november?.partial,
      november?.covered_from,
    ]).toEqual(["2026-11-30", "true", TABLE_FIRST_RECORD_AT]);
  });

  test("given runs in several weeks of a month then the month's median comes from its runs", () => {
    expect(
      measures(periodRow(summaryRows, "month", "2026-11-01", "uk_wide")),
    ).toEqual({
      runs: "8",
      failed_runs: "1",
      successful_runs: "7",
      min_seconds: "100.0",
      // The median of November's seven run times. The weeks' medians (900,
      // 250, 240 and 1,000 seconds) would give 575.
      p50_seconds: "300.0",
      p95_seconds: null,
      max_seconds: "1000.0",
    });
  });

  test("given runs of several .py versions then each version has a row per report row, including runs after the last complete week", () => {
    const latestVersionRows = summaryRows.filter(
      (row) => row.view === "py_version" && row.py_version === "6.20.4",
    );
    expect(latestVersionRows.map((row) => row.row_id).sort()).toEqual(
      [...REPORT_ROW_IDS].sort(),
    );
    expect(versionRow(summaryRows, "6.20.4", "uk_wide")?.runs).toBe("1");
    expect(versionRow(summaryRows, "6.20.0", "us_nationwide")?.runs).toBe("20");
    expect(versionRow(summaryRows, "6.16.0", "uk_wide")?.runs).toBe("5");
  });

  test("given a .py version first seen less than 24 hours after the table's first record then it is marked partial", () => {
    expect(versionRow(summaryRows, "6.12.0", "uk_wide")?.partial).toBe("true");
    expect(versionRow(summaryRows, "6.16.0", "uk_wide")?.partial).toBe("false");
  });

  test("given any output row then it carries the latest copy's time as data_through", () => {
    expect(summaryRows.length).toBeGreaterThan(0);
    expect(new Set(summaryRows.map((row) => row.data_through))).toEqual(
      new Set([FIRST_COPY_RAN_AT]),
    );
  });
});

// A second table, for edges: its first record and the latest copy both fall
// exactly on a Monday at 00:00 UTC.
const EDGE_TABLE_FIRST_RECORD_AT = "2026-11-02T00:00:00Z";
const EDGE_COPY_RAN_AT = "2026-11-16T00:00:00Z";

function edgeRow(changes: Partial<RunsTableRow>): RunsTableRow {
  return runsTableRow({ copiedAt: EDGE_COPY_RAN_AT, ...changes });
}

const EDGE_FIXTURE_ROWS: RunsTableRow[] = [
  edgeRow({ finishedAt: EDGE_TABLE_FIRST_RECORD_AT, durationSeconds: 100 }),
  // A call preempted on Sunday night and successful on Monday.
  edgeRow({
    callId: "fc-across-the-week-end",
    finishedAt: "2026-11-08T23:50:00Z",
    durationSeconds: 60,
    outcome: "interrupted",
    attributes: { job_attempts: 1 },
  }),
  edgeRow({
    callId: "fc-across-the-week-end",
    finishedAt: "2026-11-09T00:20:00Z",
    durationSeconds: 300,
    attributes: { job_attempts: 2 },
  }),
  // Two records of one call without attempt numbers: the later one decides.
  edgeRow({
    callId: "fc-without-attempt-numbers",
    finishedAt: "2026-11-10T10:00:00Z",
    durationSeconds: 30,
    outcome: "error",
    attributes: {},
  }),
  edgeRow({
    callId: "fc-without-attempt-numbers",
    finishedAt: "2026-11-10T10:30:00Z",
    durationSeconds: 200,
    attributes: {},
  }),
  // Two records without call IDs: each counts as a call of its own.
  edgeRow({
    callId: null,
    finishedAt: "2026-11-11T10:00:00Z",
    durationSeconds: 400,
  }),
  edgeRow({
    callId: null,
    finishedAt: "2026-11-11T11:00:00Z",
    durationSeconds: 500,
  }),
  // A successful call with no recorded run time.
  edgeRow({ finishedAt: "2026-11-12T10:00:00Z", durationSeconds: null }),
  // Utah: a call with no recorded outcome.
  edgeRow({
    finishedAt: "2026-11-12T11:00:00Z",
    region: "state/ut",
    country: "us",
    outcome: null,
  }),
  // Rhode Island: two .py versions first seen 23 and 25 hours after the
  // table's first record.
  edgeRow({
    finishedAt: "2026-11-02T23:00:00Z",
    region: "state/ri",
    country: "us",
    pyVersion: "6.16.1",
  }),
  edgeRow({
    finishedAt: "2026-11-03T01:00:00Z",
    region: "state/ri",
    country: "us",
    pyVersion: "6.16.2",
  }),
];

describe.skipIf(!BIGQUERY_TEST_PROJECT)(
  "run-times summary query at period edges",
  () => {
    let edgeRows: BigQueryRow[] = [];

    beforeAll(() => {
      edgeRows = runBigQuery(
        summarySql(EDGE_FIXTURE_ROWS, API_V2_SWITCHED_AFTER_THE_RECORDS),
      );
    }, 120_000);

    test("given a call whose attempts finish either side of a week's end then only its last attempt's week counts it", () => {
      expect(periodRow(edgeRows, "week", "2026-11-02", "uk_wide")?.runs).toBe(
        "1",
      );
    });

    test("given calls without attempt numbers or call IDs and a success without a time then the week counts each call once and times only the timed ones", () => {
      expect(
        measures(periodRow(edgeRows, "week", "2026-11-09", "uk_wide")),
      ).toEqual({
        runs: "5",
        failed_runs: "0",
        successful_runs: "5",
        min_seconds: "200.0",
        p50_seconds: "350.0",
        p95_seconds: null,
        max_seconds: "500.0",
      });
    });

    test("given the latest copy ran exactly at a week's end then that week is complete and its month is not", () => {
      const weekStarts = [
        ...new Set(rowsOfView(edgeRows, "week").map((row) => row.period_start)),
      ];
      expect(weekStarts.sort()).toEqual(["2026-11-02", "2026-11-09"]);
      expect(rowsOfView(edgeRows, "month")).toEqual([]);
    });

    test("given a call with no recorded outcome then it counts as a failed run", () => {
      expect(
        measures(periodRow(edgeRows, "week", "2026-11-09", "utah")),
      ).toEqual({
        runs: "1",
        failed_runs: "1",
        successful_runs: "0",
        min_seconds: null,
        p50_seconds: null,
        p95_seconds: null,
        max_seconds: null,
      });
    });

    test("given .py versions first seen 23 and 25 hours after the table's first record then only the first is partial", () => {
      expect(versionRow(edgeRows, "6.16.1", "rhode_island")?.partial).toBe(
        "true",
      );
      expect(versionRow(edgeRows, "6.16.2", "rhode_island")?.partial).toBe(
        "false",
      );
    });

    test("given the table's first record exactly at a week's start then that week is not partial", () => {
      const firstWeek = periodRow(edgeRows, "week", "2026-11-02", "uk_wide");
      expect([firstWeek?.partial, firstWeek?.covered_from]).toEqual([
        "false",
        EDGE_TABLE_FIRST_RECORD_AT,
      ]);
    });
  },
);

// A third table, across the switch to API v2, which here happens on
// Wednesday 25 November 2026 at 12:00 UTC. The latest copy ran in the week of
// 14 December, so the weeks up to 7 December and the month of November are
// complete, and December is not.
const SWITCH_COPY_RAN_AT = "2026-12-14T05:00:00Z";
const API_V2_SWITCHED_AT = "2026-11-25T12:00:00Z";
const SWITCH_TABLE_FIRST_RECORD_AT = "2026-11-02T13:32:00Z";

function apiV1Row(changes: Partial<RunsTableRow>): RunsTableRow {
  return runsTableRow({ copiedAt: SWITCH_COPY_RAN_AT, ...changes });
}

function apiV2Row(
  reportRunId: string,
  changes: Partial<RunsTableRow>,
): RunsTableRow {
  return apiV2ReportRunRow(reportRunId, {
    copiedAt: SWITCH_COPY_RAN_AT,
    ...changes,
  });
}

// `row` without the report run it names, as a comparison run's record is.
function namingNoReportRun(row: RunsTableRow): RunsTableRow {
  const attributes = Object.fromEntries(
    Object.entries(row.attributes).filter(
      ([name]) => name !== "database_table" && name !== "database_row_id",
    ),
  );
  return { ...row, attributes };
}

const SWITCH_FIXTURE_ROWS: RunsTableRow[] = [
  // The table's first record, an API v1 call in the week of 2 November.
  apiV1Row({
    finishedAt: SWITCH_TABLE_FIRST_RECORD_AT,
    durationSeconds: 100,
    pyVersion: "6.16.0",
  }),
  // The week of the switch, UK-wide. Counted: an API v1 call before it and an
  // API v2 report run after it, on the same .py version. Not counted: an API
  // v2 report run before the switch, on the .py version of Utah's later
  // runs, and an API v1 call after it, on a .py version no other call used.
  apiV1Row({
    finishedAt: "2026-11-24T10:00:00Z",
    durationSeconds: 200,
    pyVersion: "6.20.5",
  }),
  apiV2Row("report-run-before-the-switch", {
    finishedAt: "2026-11-25T10:00:00Z",
    durationSeconds: 999,
    pyVersion: "6.20.6",
  }),
  apiV1Row({
    finishedAt: "2026-11-26T09:00:00Z",
    durationSeconds: 777,
    pyVersion: "6.20.9",
  }),
  apiV2Row("report-run-after-the-switch", {
    finishedAt: "2026-11-26T10:00:00Z",
    durationSeconds: 400,
  }),
  // The week of the switch, California: an API v2 report run that finished
  // exactly at the switch counts, and an API v1 call that did doesn't.
  apiV2Row("report-run-at-the-switch", {
    finishedAt: API_V2_SWITCHED_AT,
    durationSeconds: 250,
    country: "us",
    region: "state/ca",
  }),
  apiV1Row({
    finishedAt: API_V2_SWITCHED_AT,
    durationSeconds: 650,
    country: "us",
    region: "state/ca",
  }),
  // The week of the switch, Utah: a report run whose short record finished
  // before the switch and whose long one, which decides it, after it. It
  // counts, with the long one's time.
  apiV2Row("report-run-across-the-switch", {
    finishedAt: "2026-11-25T11:59:00Z",
    durationSeconds: 2,
    country: "us",
    region: "state/ut",
  }),
  apiV2Row("report-run-across-the-switch", {
    finishedAt: "2026-11-25T12:30:00Z",
    durationSeconds: 500,
    country: "us",
    region: "state/ut",
  }),
  // The week of the switch, Rhode Island: a report run whose long record,
  // which decides it, finished before the switch, and whose short one after
  // it. It doesn't count.
  apiV2Row("report-run-decided-before-the-switch", {
    finishedAt: "2026-11-25T11:00:00Z",
    durationSeconds: 600,
    country: "us",
    region: "state/ri",
  }),
  apiV2Row("report-run-decided-before-the-switch", {
    finishedAt: "2026-11-25T12:10:00Z",
    durationSeconds: 1,
    country: "us",
    region: "state/ri",
  }),
  // UK-wide, week of 30 November.
  apiV2Row("report-run-uk-wide", {
    finishedAt: "2026-12-02T10:00:00Z",
    durationSeconds: 300,
  }),
  // US nationwide, week of 7 December: an API v1 call, not counted after the
  // switch, and a report run with a second call, which found the run already
  // started and ended within seconds.
  apiV1Row({
    finishedAt: "2026-12-08T09:00:00Z",
    durationSeconds: 150,
    country: "us",
    region: "us",
  }),
  apiV2Row("report-run-repeated", {
    finishedAt: "2026-12-08T10:01:00Z",
    durationSeconds: 3,
    country: "us",
    region: "us",
  }),
  apiV2Row("report-run-repeated", {
    finishedAt: "2026-12-08T10:05:00Z",
    durationSeconds: 400,
    country: "us",
    region: "us",
  }),
  // Rhode Island, week of 7 December: a report run whose second call's short
  // successful record finished after its long one.
  apiV2Row("report-run-long-then-short", {
    finishedAt: "2026-12-08T11:00:00Z",
    durationSeconds: 350,
    country: "us",
    region: "state/ri",
  }),
  apiV2Row("report-run-long-then-short", {
    finishedAt: "2026-12-08T11:30:00Z",
    durationSeconds: 1,
    country: "us",
    region: "state/ri",
  }),
  // UK local areas, week of 7 December: a report run that failed after a
  // second call's short record succeeded, a known limit.
  apiV2Row("report-run-failed-after-short-success", {
    finishedAt: "2026-12-08T12:01:00Z",
    durationSeconds: 2,
    breakdown: "local_areas",
  }),
  apiV2Row("report-run-failed-after-short-success", {
    finishedAt: "2026-12-08T12:15:00Z",
    durationSeconds: 900,
    outcome: "error",
    breakdown: "local_areas",
  }),
  // California, week of 7 December: a report run whose two calls failed.
  apiV2Row("report-run-failed", {
    finishedAt: "2026-12-09T10:00:00Z",
    durationSeconds: 50,
    outcome: "error",
    country: "us",
    region: "state/ca",
  }),
  apiV2Row("report-run-failed", {
    finishedAt: "2026-12-09T10:02:00Z",
    durationSeconds: 2,
    outcome: "error",
    country: "us",
    region: "state/ca",
  }),
  // Utah, week of 7 December: one report run counted, and two that aren't: a
  // year of a multi-year report, and a report for 2030.
  apiV2Row("report-run-utah", {
    finishedAt: "2026-12-10T10:00:00Z",
    durationSeconds: 200,
    country: "us",
    region: "state/ut",
    pyVersion: "6.20.6",
  }),
  apiV2Row("report-run-utah-budget-window-year", {
    finishedAt: "2026-12-10T11:00:00Z",
    country: "us",
    region: "state/ut",
    pyVersion: "6.20.6",
    attributes: { report_type: "budget_window_year" },
  }),
  apiV2Row("report-run-utah-2030", {
    finishedAt: "2026-12-10T12:00:00Z",
    country: "us",
    region: "state/ut",
    simulationYear: 2030,
    pyVersion: "6.20.6",
  }),
  // Week of 7 December, not counted in any row: a household report run, which
  // another function records; a comparison run, whose record names no report
  // run; and a simulation worker's record.
  apiV2Row("report-run-household", {
    finishedAt: "2026-12-11T10:00:00Z",
    operationName: "v2_household_execution",
    scope: "household",
    country: "us",
    region: "us",
  }),
  namingNoReportRun(
    apiV2Row("comparison-run", {
      finishedAt: "2026-12-11T11:00:00Z",
      executionMode: "shadow",
    }),
  ),
  {
    ...apiV2Row("simulation-run", {
      finishedAt: "2026-12-11T12:00:00Z",
      operationName: "v2_economy_simulation_execution",
    }),
    attributes: {
      database_table: "simulation_runs",
      database_row_id: "simulation-run",
    },
  },
  // UK-wide, week of 14 December, which was still running at the copy.
  apiV2Row("report-run-after-the-copy", {
    finishedAt: "2026-12-14T04:00:00Z",
  }),
];

// Runs counted in the weekly view: API v1's two calls before the switch, and
// API v2's report runs from it: in the week of the switch, UK-wide's,
// California's and Utah's; then UK-wide's, US nationwide's, Rhode Island's,
// UK local areas', California's and Utah's.
const RUNS_COUNTED_ACROSS_THE_SWITCH = 11;

describe.skipIf(!BIGQUERY_TEST_PROJECT)(
  "run-times summary query across the switch to API v2",
  () => {
    let switchRows: BigQueryRow[] = [];

    beforeAll(() => {
      switchRows = runBigQuery(
        summarySql(SWITCH_FIXTURE_ROWS, API_V2_SWITCHED_AT),
      );
    }, 120_000);

    test("given the week of the switch then it counts API v1's calls before it and API v2's report runs after it together", () => {
      const switchWeek = periodRow(switchRows, "week", "2026-11-23", "uk_wide");
      expect(measures(switchWeek)).toEqual({
        runs: "2",
        failed_runs: "0",
        successful_runs: "2",
        min_seconds: "200.0",
        // The median of the API v1 call's 200 s and the API v2 report run's
        // 400 s.
        p50_seconds: "300.0",
        p95_seconds: null,
        max_seconds: "400.0",
      });
    });

    test("given an API v2 report run and an API v1 call that finished exactly at the switch then only the report run counts", () => {
      expect(
        measures(periodRow(switchRows, "week", "2026-11-23", "california")),
      ).toEqual({
        runs: "1",
        failed_runs: "0",
        successful_runs: "1",
        min_seconds: "250.0",
        p50_seconds: "250.0",
        p95_seconds: null,
        max_seconds: "250.0",
      });
    });

    test("given report runs with records on both sides of the switch then the side of each one's deciding record decides whether it counts", () => {
      expect(
        measures(periodRow(switchRows, "week", "2026-11-23", "utah")),
      ).toEqual({
        runs: "1",
        failed_runs: "0",
        successful_runs: "1",
        min_seconds: "500.0",
        p50_seconds: "500.0",
        p95_seconds: null,
        max_seconds: "500.0",
      });
      expect(
        periodRow(switchRows, "week", "2026-11-23", "rhode_island")?.runs,
      ).toBe("0");
    });

    test("given an API v1 call after the switch then no row counts it", () => {
      expect(
        periodRow(switchRows, "week", "2026-12-07", "us_nationwide")?.runs,
      ).toBe("1");
      expect(versionRow(switchRows, "6.20.9", "uk_wide")).toBeUndefined();
    });

    test("given the weeks on either side of the switch then each complete week has a row, and only the week of the table's first record is partial", () => {
      const weekPartials = Object.fromEntries(
        rowsOfView(switchRows, "week")
          .filter((row) => row.row_id === "uk_wide")
          .map((row) => [row.period_start, row.partial]),
      );
      expect(weekPartials).toEqual({
        "2026-11-02": "true",
        "2026-11-09": "false",
        "2026-11-16": "false",
        "2026-11-23": "false",
        "2026-11-30": "false",
        "2026-12-07": "false",
      });
      expect(rowIdsByWeek(switchRows)["2026-12-07"]).toEqual(
        [...REPORT_ROW_IDS].sort(),
      );
    });

    test("given the month of the switch then it counts both APIs' runs together, in one row per report row", () => {
      const november = periodRow(switchRows, "month", "2026-11-01", "uk_wide");
      expect(
        rowsOfView(switchRows, "month")
          .map((row) => `${row.period_start} ${row.row_id}`)
          .sort(),
      ).toEqual(REPORT_ROW_IDS.map((rowId) => `2026-11-01 ${rowId}`).sort());
      expect(measures(november)).toEqual({
        runs: "3",
        failed_runs: "0",
        successful_runs: "3",
        min_seconds: "100.0",
        p50_seconds: "200.0",
        p95_seconds: null,
        max_seconds: "400.0",
      });
    });

    test("given .py versions on either side of the switch then each spans its API v1 records before the switch and its API v2 records after it", () => {
      expect(
        rowsOfView(switchRows, "py_version")
          .filter((row) => row.row_id === "uk_wide")
          .map((row) => row.py_version)
          .sort(),
      ).toEqual(["6.16.0", "6.20.5", "6.20.6"]);
      // From the table's first record only: the API v1 call on it after the
      // switch (US nationwide, 8 December) leaves its dates alone.
      expect(versionRow(switchRows, "6.16.0", "uk_wide")).toMatchObject({
        period_start: "2026-11-02",
        period_end: "2026-11-02",
      });
      // From the API v1 call before the switch to the API v2 report run after
      // the copy, with the two report runs between them; the API v2 report
      // run before the switch doesn't count.
      expect(versionRow(switchRows, "6.20.5", "uk_wide")).toMatchObject({
        period_start: "2026-11-24",
        period_end: "2026-12-14",
        runs: "4",
        partial: "false",
      });
      // From Utah's report runs; the API v2 report run on it before the switch
      // doesn't count.
      expect(versionRow(switchRows, "6.20.6", "utah")).toMatchObject({
        period_start: "2026-12-10",
        runs: "1",
      });
    });

    test("given a report run with a second call's short successful record then it counts once, with its longest successful record's time", () => {
      expect(
        measures(periodRow(switchRows, "week", "2026-12-07", "us_nationwide")),
      ).toEqual({
        runs: "1",
        failed_runs: "0",
        successful_runs: "1",
        min_seconds: "400.0",
        p50_seconds: "400.0",
        p95_seconds: null,
        max_seconds: "400.0",
      });
    });

    test("given a report run whose short successful record finished after its long one then the long one decides its time", () => {
      expect(
        measures(periodRow(switchRows, "week", "2026-12-07", "rhode_island")),
      ).toEqual({
        runs: "1",
        failed_runs: "0",
        successful_runs: "1",
        min_seconds: "350.0",
        p50_seconds: "350.0",
        p95_seconds: null,
        max_seconds: "350.0",
      });
    });

    test("given a report run whose long record failed after a second call's short record succeeded then it counts as a success with the short time", () => {
      expect(
        measures(periodRow(switchRows, "week", "2026-12-07", "uk_local_areas")),
      ).toEqual({
        runs: "1",
        failed_runs: "0",
        successful_runs: "1",
        min_seconds: "2.0",
        p50_seconds: "2.0",
        p95_seconds: null,
        max_seconds: "2.0",
      });
    });

    test("given a report run whose calls all failed then it counts once as a failed run", () => {
      expect(
        measures(periodRow(switchRows, "week", "2026-12-07", "california")),
      ).toEqual({
        runs: "1",
        failed_runs: "1",
        successful_runs: "0",
        min_seconds: null,
        p50_seconds: null,
        p95_seconds: null,
        max_seconds: null,
      });
    });

    test("given a year of a multi-year report and a report for a later year then no row counts them", () => {
      expect(
        measures(periodRow(switchRows, "week", "2026-12-07", "utah")),
      ).toEqual({
        runs: "1",
        failed_runs: "0",
        successful_runs: "1",
        min_seconds: "200.0",
        p50_seconds: "200.0",
        p95_seconds: null,
        max_seconds: "200.0",
      });
    });

    test("given a household report run, a comparison run and a simulation worker's record then no row counts them", () => {
      expect(periodRow(switchRows, "week", "2026-12-07", "uk_wide")?.runs).toBe(
        "0",
      );
      expect(totalRuns(rowsOfView(switchRows, "week"))).toBe(
        RUNS_COUNTED_ACROSS_THE_SWITCH,
      );
    });

    test("given the switch then every row still carries the table's first record and the latest copy", () => {
      expect(
        periodRow(switchRows, "week", "2026-11-02", "uk_wide")?.covered_from,
      ).toBe(SWITCH_TABLE_FIRST_RECORD_AT);
      expect(new Set(switchRows.map((row) => row.data_through))).toEqual(
        new Set([SWITCH_COPY_RAN_AT]),
      );
    });
  },
);

describe.skipIf(!BIGQUERY_TEST_PROJECT)(
  "run-times summary query with the switch at the start of a week",
  () => {
    let weekStartRows: BigQueryRow[] = [];

    beforeAll(() => {
      weekStartRows = runBigQuery(
        summarySql(EDGE_FIXTURE_ROWS, "2026-11-09T00:00:00Z"),
      );
    }, 120_000);

    test("given the switch at a Monday's start then the week before it counts API v1's call and the week from it counts no API v1 call", () => {
      expect(
        Object.fromEntries(
          rowsOfView(weekStartRows, "week")
            .filter((row) => row.row_id === "uk_wide")
            .map((row) => [row.period_start, row.runs]),
        ),
      ).toEqual({
        // The table's first record; the call across the week's end counts
        // nowhere, as its last attempt finished after the switch.
        "2026-11-02": "1",
        "2026-11-09": "0",
      });
    });
  },
);
