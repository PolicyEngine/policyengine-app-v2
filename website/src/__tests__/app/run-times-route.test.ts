// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import * as runTimesRoute from "@/app/api/run-times/route";
import { RUN_TIMES_SUMMARY_URL_ENV } from "@/lib/runTimes";

import {
  SUMMARY_FILE_URL,
  runTimesSummary,
  summaryFile,
} from "../helpers/runTimesSummaryFixtures";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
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
    vi.stubEnv(RUN_TIMES_SUMMARY_URL_ENV, SUMMARY_FILE_URL);
    fetchMock.mockResolvedValue(jsonResponse(summaryFile()));

    // When
    const response = await runTimesRoute.GET();

    // Then
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(runTimesSummary());
    expect(fetchMock).toHaveBeenCalledWith(SUMMARY_FILE_URL, {
      next: { revalidate: 3600 },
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
