// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import * as runTimesRoute from "@/app/api/run-times/route";
import { RUN_TIMES_SUMMARY_URL_ENV } from "@/lib/runTimes";

import {
  PACKAGE_VERSIONS,
  PY_6_20_0_RELEASE,
  SUMMARY_FILE_URL,
  pypiReleaseUrl,
  runTimesSummary,
  summaryFile,
} from "../helpers/runTimesSummaryFixtures";

// Next.js's cache needs its server. This one stores nothing; it records how
// long the route asks for a read to be kept, and what is read through it.
const cachedReads = vi.hoisted(() => ({
  options: [] as { revalidate?: number | false }[],
  pyVersions: [] as string[],
}));
vi.mock("next/cache", () => ({
  unstable_cache: <Read>(
    read: (pyVersion: string) => Promise<Read>,
    _keyParts: string[],
    options: { revalidate?: number | false },
  ) => {
    cachedReads.options.push(options);
    return (pyVersion: string) => {
      cachedReads.pyVersions.push(pyVersion);
      return read(pyVersion);
    };
  },
}));

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// The summary file answers, and PyPI answers as `answerFromPypi` does.
function stubSummaryAndPypi(answerFromPypi: (url: string) => Response) {
  vi.stubEnv(RUN_TIMES_SUMMARY_URL_ENV, SUMMARY_FILE_URL);
  fetchMock.mockImplementation(async (input) =>
    String(input) === SUMMARY_FILE_URL
      ? jsonResponse(summaryFile())
      : answerFromPypi(String(input)),
  );
}

describe("GET /api/run-times", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    // Route errors are logged; keep the test output quiet.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("given no summary address then it answers 503 without reading anything", async () => {
    // Given
    vi.stubEnv(RUN_TIMES_SUMMARY_URL_ENV, "");

    // When
    const response = await runTimesRoute.GET();

    // Then
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "The run-time summary's address is not set",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("given the summary address then it returns the summary read from it", async () => {
    // Given
    stubSummaryAndPypi(() => jsonResponse({ message: "Not Found" }, 404));

    // When
    const response = await runTimesRoute.GET();

    // Then
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(runTimesSummary());
    expect(fetchMock).toHaveBeenCalledWith(SUMMARY_FILE_URL, {
      next: { revalidate: 3600 },
    });
  });

  test("given PyPI's release metadata then the answer holds each .py version's package versions", async () => {
    // Given
    stubSummaryAndPypi((url) =>
      url === pypiReleaseUrl("6.20.0")
        ? jsonResponse(PY_6_20_0_RELEASE)
        : jsonResponse({ message: "Not Found" }, 404),
    );

    // When
    const response = await runTimesRoute.GET();

    // Then
    expect(await response.json()).toEqual({
      ...runTimesSummary(),
      package_versions: PACKAGE_VERSIONS,
    });
  });

  test("given the summary then what is read of each .py release is kept for a day", async () => {
    // Given
    cachedReads.pyVersions.length = 0;
    stubSummaryAndPypi(() => jsonResponse(PY_6_20_0_RELEASE));

    // When
    await runTimesRoute.GET();

    // Then
    expect(cachedReads).toEqual({
      options: [{ revalidate: 86400 }],
      pyVersions: ["6.19.0", "6.20.0"],
    });
  });

  test("given PyPI fails then it still answers 200 with the summary and no package version", async () => {
    // Given
    stubSummaryAndPypi(() => jsonResponse({ message: "Server error" }, 500));

    // When
    const response = await runTimesRoute.GET();

    // Then
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ...runTimesSummary(),
      package_versions: {
        "6.19.0": { us: null, uk: null },
        "6.20.0": { us: null, uk: null },
      },
    });
  });

  test("given the summary is read then shared caches keep it for an hour", async () => {
    // Given
    vi.stubEnv(RUN_TIMES_SUMMARY_URL_ENV, SUMMARY_FILE_URL);
    fetchMock.mockResolvedValue(jsonResponse(summaryFile()));

    // When
    const response = await runTimesRoute.GET();

    // Then
    expect(response.headers.get("Cache-Control")).toBe(
      "s-maxage=3600, stale-while-revalidate=60",
    );
  });

  test("given the summary file is missing then it answers 502", async () => {
    // Given
    vi.stubEnv(RUN_TIMES_SUMMARY_URL_ENV, SUMMARY_FILE_URL);
    fetchMock.mockResolvedValue(jsonResponse({ error: "No such object" }, 404));

    // When
    const response = await runTimesRoute.GET();

    // Then
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "Failed to read the run-time summary",
    });
  });

  test("given a summary file that is not a summary then it answers 502", async () => {
    // Given
    vi.stubEnv(RUN_TIMES_SUMMARY_URL_ENV, SUMMARY_FILE_URL);
    fetchMock.mockResolvedValue(jsonResponse({ rows: "not a list" }));

    // When
    const response = await runTimesRoute.GET();

    // Then
    expect(response.status).toBe(502);
  });
});
