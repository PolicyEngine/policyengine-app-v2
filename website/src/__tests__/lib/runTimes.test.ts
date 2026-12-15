import { describe, expect, test, vi } from "vitest";

import {
  RUN_TIME_APIS,
  RUN_TIME_REPORT_ROWS,
  RUN_TIME_ROW_IDS,
  RunTimesSummaryError,
  loadRunTimesSummary,
  parseRunTimesSummary,
  seriesForView,
  type FetchLike,
  type RunTimePeriod,
  type RunTimeRowSeries,
} from "@/lib/runTimes";

import {
  API_V2_FIRST_RECORD_AT,
  API_V2_UK_WIDE_WEEKS,
  DATA_THROUGH,
  GENERATED_AT,
  SUMMARY_FILE_URL,
  runTimePeriods,
  runTimesSummary,
  summaryFile,
} from "../helpers/runTimesSummaryFixtures";

const REVALIDATE_SECONDS = 3600;

const REPORT_ROW_IDS = [
  "uk_wide",
  "uk_local_areas",
  "us_nationwide",
  "california",
  "utah",
  "rhode_island",
];

function findPeriod(
  periods: RunTimePeriod[],
  view: RunTimePeriod["view"],
  rowId: RunTimePeriod["row_id"],
  periodStart: string,
): RunTimePeriod | undefined {
  return periods.find(
    (candidate) =>
      candidate.view === view &&
      candidate.row_id === rowId &&
      candidate.period_start === periodStart,
  );
}

// One API's periods of a report row's series.
function apiPeriods(
  rowSeries: RunTimeRowSeries | undefined,
  api: string,
): RunTimePeriod[] | undefined {
  return rowSeries?.apis?.find((apiSeries) => apiSeries.api === api)?.periods;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("parseRunTimesSummary", () => {
  test("given the published file then every summary row is kept in a fixed order", () => {
    // Given
    const file = summaryFile();

    // When
    const summary = parseRunTimesSummary(file);

    // Then
    expect(summary).toEqual(runTimesSummary());
  });

  test("given counts written as strings then they are read as numbers", () => {
    // Given
    const file = summaryFile({ countsAsStrings: true });

    // When
    const summary = parseRunTimesSummary(file);

    // Then
    expect(
      findPeriod(summary.periods, "week", "uk_wide", "2026-11-09"),
    ).toMatchObject({ runs: 24, failed_runs: 1, successful_runs: 23 });
  });

  test("given the published file then the summary carries the data's end and the file's time", () => {
    // When
    const summary = parseRunTimesSummary(summaryFile());

    // Then
    expect(summary).toMatchObject({
      data_through: DATA_THROUGH,
      generated_at: GENERATED_AT,
    });
  });

  test("given a p95 left blank below 20 runs then it stays blank", () => {
    // When
    const summary = parseRunTimesSummary(summaryFile());

    // Then
    expect(
      findPeriod(summary.periods, "week", "uk_wide", "2026-11-16")?.p95_seconds,
    ).toBeNull();
  });

  test("given a week with no runs then its times are blank", () => {
    // When
    const summary = parseRunTimesSummary(summaryFile());

    // Then
    expect(
      findPeriod(summary.periods, "week", "rhode_island", "2026-11-02"),
    ).toMatchObject({
      runs: 0,
      min_seconds: null,
      p50_seconds: null,
      p95_seconds: null,
      max_seconds: null,
    });
  });

  test("given API v2's rows then they are kept under their own report rows", () => {
    // When
    const summary = parseRunTimesSummary(summaryFile());

    // Then
    expect(
      findPeriod(summary.periods, "week", "api_v2_uk_wide", "2026-11-16"),
    ).toEqual({
      view: "week",
      period_start: "2026-11-16",
      period_end: "2026-11-22",
      py_version: null,
      row_id: "api_v2_uk_wide",
      ...API_V2_UK_WIDE_WEEKS["2026-11-16"],
      partial: true,
      covered_from: API_V2_FIRST_RECORD_AT,
    });
  });

  test("given rows of an unknown view or report row then they are left out", () => {
    // Given
    const file = summaryFile();
    const [firstRow] = file.rows;
    file.rows.push(
      { ...firstRow, view: "day" },
      { ...firstRow, row_id: "state/tx" },
    );

    // When
    const summary = parseRunTimesSummary(file);

    // Then
    expect(summary.periods).toHaveLength(runTimePeriods().length);
  });

  test("given a document without rows then it is refused", () => {
    expect(() => parseRunTimesSummary({ generated_at: GENERATED_AT })).toThrow(
      RunTimesSummaryError,
    );
  });

  test("given a count that is not a whole number then the file is refused", () => {
    // Given
    const file = summaryFile();
    file.rows[0] = { ...file.rows[0], runs: "five" };

    // Then
    expect(() => parseRunTimesSummary(file)).toThrow(RunTimesSummaryError);
  });

  test("given two rows for the same period and report row then the file is refused", () => {
    // Given
    const file = summaryFile();
    file.rows.push({ ...file.rows[0] });

    // Then
    expect(() => parseRunTimesSummary(file)).toThrow(RunTimesSummaryError);
  });

  test("given rows written as JSON strings then they are read", () => {
    // Given
    const file = summaryFile();
    const rowsAsStrings = {
      ...file,
      rows: file.rows.map((summaryRow) => JSON.stringify(summaryRow)),
    };

    // When
    const summary = parseRunTimesSummary(rowsAsStrings);

    // Then
    expect(summary).toEqual(runTimesSummary());
  });

  test("given a row written as a string that is not JSON then the file is refused", () => {
    // Given
    const file = summaryFile();
    const rows: unknown[] = [...file.rows, "not json"];

    // Then
    expect(() => parseRunTimesSummary({ ...file, rows })).toThrow(
      RunTimesSummaryError,
    );
  });

  test("given a .py version listed twice under different dates then the file is refused", () => {
    // Given
    const file = summaryFile();
    const versionRow = file.rows.find(
      (summaryRow) => summaryRow.view === "py_version",
    );
    file.rows.push({ ...versionRow, period_start: "2026-11-01" });

    // Then
    expect(() => parseRunTimesSummary(file)).toThrow(RunTimesSummaryError);
  });

  test("given a week listed twice then the file is refused", () => {
    // Given
    const file = summaryFile();
    const weekRow = file.rows.find((summaryRow) => summaryRow.view === "week");
    file.rows.push({ ...weekRow, period_end: "2026-11-30" });

    // Then
    expect(() => parseRunTimesSummary(file)).toThrow(RunTimesSummaryError);
  });

  test("given a date that doesn't exist then the file is refused", () => {
    // Given
    const file = summaryFile();
    file.rows[0] = { ...file.rows[0], period_end: "2026-13-01" };

    // Then
    expect(() => parseRunTimesSummary(file)).toThrow(RunTimesSummaryError);
  });

  test("given no rows then the data's end is unknown", () => {
    // When
    const summary = parseRunTimesSummary({
      generated_at: GENERATED_AT,
      rows: [],
    });

    // Then
    expect(summary).toEqual({
      generated_at: GENERATED_AT,
      data_through: null,
      periods: [],
    });
  });
});

describe("RUN_TIME_REPORT_ROWS", () => {
  test("given the summary's row IDs then each is one API's row of exactly one report", () => {
    // When
    const reportRowIds = RUN_TIME_REPORT_ROWS.flatMap((row) =>
      RUN_TIME_APIS.map((api) => row.rowIds[api]),
    );

    // Then
    expect([...reportRowIds].sort()).toEqual([...RUN_TIME_ROW_IDS].sort());
  });
});

describe("seriesForView", () => {
  test("given the weekly view then the six report rows come in page order", () => {
    // When
    const series = seriesForView(runTimesSummary(), "week");

    // Then
    expect(series.map((rowSeries) => rowSeries.row.id)).toEqual(REPORT_ROW_IDS);
  });

  test("given the weekly view then each report row has API v1's periods and then API v2's", () => {
    // When
    const [ukWide] = seriesForView(runTimesSummary(), "week");

    // Then
    expect(ukWide?.apis?.map((apiSeries) => apiSeries.api)).toEqual([
      "v1",
      "v2",
    ]);
    expect(
      apiPeriods(ukWide, "v2")?.map((weekPeriod) => [
        weekPeriod.row_id,
        weekPeriod.period_start,
      ]),
    ).toEqual([
      ["api_v2_uk_wide", "2026-11-16"],
      ["api_v2_uk_wide", "2026-11-23"],
    ]);
  });

  test("given the weekly view then each row's weeks run oldest first", () => {
    // When
    const [ukWide] = seriesForView(runTimesSummary(), "week");

    // Then
    expect(
      apiPeriods(ukWide, "v1")?.map((weekPeriod) => weekPeriod.period_start),
    ).toEqual(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]);
  });

  test("given the .py version view then each row's versions run oldest first", () => {
    // When
    const [ukWide] = seriesForView(runTimesSummary(), "py_version");

    // Then
    expect(
      apiPeriods(ukWide, "v1")?.map(
        (versionPeriod) => versionPeriod.py_version,
      ),
    ).toEqual(["6.19.0", "6.20.0"]);
  });

  test("given two .py versions that start on the same date then they are ordered part by part", () => {
    // Given
    const summary = runTimesSummary();
    const versionPeriods = summary.periods.filter(
      (summaryPeriod) =>
        summaryPeriod.view === "py_version" &&
        summaryPeriod.row_id === "uk_wide",
    );
    const sameDayVersions = {
      ...summary,
      periods: [
        {
          ...versionPeriods[0],
          py_version: "6.10.0",
          period_start: "2026-11-12",
        },
        {
          ...versionPeriods[0],
          py_version: "6.9.0",
          period_start: "2026-11-12",
        },
      ],
    };

    // When
    const [ukWide] = seriesForView(sameDayVersions, "py_version");

    // Then
    expect(
      apiPeriods(ukWide, "v1")?.map(
        (versionPeriod) => versionPeriod.py_version,
      ),
    ).toEqual(["6.9.0", "6.10.0"]);
  });
});

describe("loadRunTimesSummary", () => {
  test("given the file's address then it is read with the revalidation time", async () => {
    // Given
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse(summaryFile()));

    // When
    const summary = await loadRunTimesSummary(
      SUMMARY_FILE_URL,
      fetchImpl,
      REVALIDATE_SECONDS,
    );

    // Then
    expect(fetchImpl).toHaveBeenCalledWith(SUMMARY_FILE_URL, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    expect(summary).toEqual(runTimesSummary());
  });

  test("given the file answers 404 then reading fails with the status", async () => {
    // Given
    const fetchImpl = vi.fn<FetchLike>(async () =>
      jsonResponse({ error: "No such object" }, 404),
    );

    // Then
    await expect(
      loadRunTimesSummary(SUMMARY_FILE_URL, fetchImpl, REVALIDATE_SECONDS),
    ).rejects.toThrow(/404/);
  });
});
