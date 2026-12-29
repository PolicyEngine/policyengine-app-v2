import { afterEach, describe, expect, test, vi } from "vitest";

import {
  RUN_TIME_ROW_IDS,
  RunTimesSummaryError,
  loadCountryPackageVersions,
  loadReleasePackageVersions,
  loadRunTimesSummary,
  parseRunTimesSummary,
  pinnedCountryPackageVersions,
  seriesForView,
  type FetchLike,
  type RunTimePeriod,
} from "@/lib/runTimes";

import {
  DATA_THROUGH,
  GENERATED_AT,
  PACKAGE_VERSIONS,
  PY_6_20_0_RELEASE,
  PY_6_28_10_REQUIRES_DIST,
  SUMMARY_FILE_URL,
  pypiReleaseUrl,
  runTimePeriods,
  runTimesSummary,
  summaryFile,
} from "../helpers/runTimesSummaryFixtures";

const REVALIDATE_SECONDS = 3600;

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

describe("seriesForView", () => {
  test("given the weekly view then the six report rows come in page order", () => {
    // When
    const series = seriesForView(runTimesSummary(), "week");

    // Then
    expect(series.map((rowSeries) => rowSeries.row.id)).toEqual([
      ...RUN_TIME_ROW_IDS,
    ]);
  });

  test("given the weekly view then each row's weeks run oldest first", () => {
    // When
    const [ukWide] = seriesForView(runTimesSummary(), "week");

    // Then
    expect(
      ukWide?.periods.map((weekPeriod) => weekPeriod.period_start),
    ).toEqual(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]);
  });

  test("given the .py version view then each row's versions run oldest first", () => {
    // When
    const [ukWide] = seriesForView(runTimesSummary(), "py_version");

    // Then
    expect(
      ukWide?.periods.map((versionPeriod) => versionPeriod.py_version),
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
      ukWide?.periods.map((versionPeriod) => versionPeriod.py_version),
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

describe("pinnedCountryPackageVersions", () => {
  test("given 6.28.10's requirements then the us and uk extras' exact versions are read", () => {
    expect(pinnedCountryPackageVersions(PY_6_28_10_REQUIRES_DIST)).toEqual({
      us: "2.177.3",
      uk: "3.12.3",
    });
  });

  test.each([
    ["a range", 'policyengine-us>=2.177.3; extra == "us"'],
    [
      "an exact version and a range",
      'policyengine-us==2.177.3,<3; extra == "us"',
    ],
    ["any 2.x version", 'policyengine-us==2.*; extra == "us"'],
  ])(
    "given the us extra pins %s then only the uk version is known",
    (_, usRequirement) => {
      expect(
        pinnedCountryPackageVersions([
          usRequirement,
          'policyengine-uk==3.12.3; extra == "uk"',
        ]),
      ).toEqual({ us: null, uk: "3.12.3" });
    },
  );

  test("given pins only outside the us and uk extras then neither version is known", () => {
    expect(
      pinnedCountryPackageVersions([
        "policyengine-us==2.177.3",
        'policyengine-uk==3.12.3; extra == "models"',
      ]),
    ).toEqual({ us: null, uk: null });
  });

  test("given a release that lists no requirements then neither version is known", () => {
    // PyPI answers null for a release without requirements.
    expect(pinnedCountryPackageVersions(null)).toEqual({ us: null, uk: null });
  });
});

describe("loadReleasePackageVersions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("given a .py version then its release is read from PyPI within 5 seconds, outside Next.js's fetch cache", async () => {
    // Given
    const timeLimit = new AbortController().signal;
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeLimit);
    const fetchImpl = vi.fn<FetchLike>(async () =>
      jsonResponse(PY_6_20_0_RELEASE),
    );

    // When
    const packageVersions = await loadReleasePackageVersions(
      "6.20.0",
      fetchImpl,
    );

    // Then: Next.js drops the signal of a fetch whose stored answer it
    // refreshes, so the fetch has no `next` option.
    expect(packageVersions).toEqual(PACKAGE_VERSIONS["6.20.0"]);
    expect(timeout).toHaveBeenCalledWith(5000);
    expect(fetchImpl.mock.calls).toEqual([
      [pypiReleaseUrl("6.20.0"), { signal: timeLimit }],
    ]);
  });

  test("given PyPI has no such release then reading it fails with the status", async () => {
    // Given
    const fetchImpl = vi.fn<FetchLike>(async () =>
      jsonResponse({ message: "Not Found" }, 404),
    );

    // Then
    await expect(
      loadReleasePackageVersions("6.19.0", fetchImpl),
    ).rejects.toThrow(/404/);
  });

  test("given an answer that is not a release's metadata then reading it fails", async () => {
    // Given
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse("maintenance"));

    // Then
    await expect(
      loadReleasePackageVersions("6.20.0", fetchImpl),
    ).rejects.toThrow(/not a release's metadata/);
  });

  test("given PyPI never answers then reading it fails once the time limit passes", async () => {
    // Given
    const timeLimit = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeLimit.signal);
    const fetchImpl = vi.fn<FetchLike>(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );

    // When
    const loading = loadReleasePackageVersions("6.20.0", fetchImpl);
    timeLimit.abort(new DOMException("Timed out", "TimeoutError"));

    // Then
    await expect(loading).rejects.toThrow("Timed out");
  });
});

describe("loadCountryPackageVersions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("given the summary then each .py version's release is read once", async () => {
    // Given
    const loadRelease = vi.fn(async () => ({ us: "2.2.2", uk: "2.174.1" }));

    // When
    const packageVersions = await loadCountryPackageVersions(
      runTimesSummary(),
      loadRelease,
    );

    // Then
    expect(loadRelease.mock.calls).toEqual([["6.19.0"], ["6.20.0"]]);
    expect(packageVersions).toEqual({
      "6.19.0": { us: "2.2.2", uk: "2.174.1" },
      "6.20.0": { us: "2.2.2", uk: "2.174.1" },
    });
  });

  test("given a release that can't be read then its entry is empty, the others are kept and the failure is logged", async () => {
    // Given
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const loadRelease = async (pyVersion: string) => {
      if (pyVersion === "6.19.0") throw new Error("PyPI answered 404");
      return PACKAGE_VERSIONS[pyVersion];
    };

    // When
    const packageVersions = await loadCountryPackageVersions(
      runTimesSummary(),
      loadRelease,
    );

    // Then
    expect(packageVersions).toEqual(PACKAGE_VERSIONS);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(String(logged.mock.calls[0])).toMatch(/6\.19\.0.*404/);
  });
});
