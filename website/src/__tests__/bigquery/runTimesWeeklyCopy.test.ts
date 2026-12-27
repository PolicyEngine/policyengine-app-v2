// @vitest-environment node
import { beforeAll, describe, expect, test } from "vitest";

import {
  BIGQUERY_TEST_PROJECT,
  type BigQueryRow,
  fillPlaceholder,
  readRunTimesFile,
  runBigQuery,
} from "../helpers/bigQuery";
import {
  FIXTURE_LOG_NAME,
  logViewSubquery,
  runSimulationLogRecord,
} from "../helpers/runTimesFixtures";

// Runs the source query of website/bigquery/run-times/weekly-copy.sql (the
// rows the copy adds to the runs table) on BigQuery over fixture log records.
// Skipped unless RUN_TIMES_BIGQUERY_PROJECT names a project to run the query
// in (see website/bigquery/run-times/README.md).

const SOURCE_BEGINS = "-- Source query begins.";
const SOURCE_ENDS = "-- Source query ends.";

function copySourceSql(): string {
  const copySql = readRunTimesFile("weekly-copy.sql");
  const begins = copySql.indexOf(SOURCE_BEGINS);
  const ends = copySql.indexOf(SOURCE_ENDS);
  expect(begins).toBeGreaterThanOrEqual(0);
  expect(ends).toBeGreaterThan(begins);
  return copySql.slice(begins + SOURCE_BEGINS.length, ends);
}

const FIXTURE_RECORDS = [
  runSimulationLogRecord("api-v1-run"),
  // The same log entry delivered twice.
  runSimulationLogRecord("repeated-entry"),
  runSimulationLogRecord("repeated-entry"),
  runSimulationLogRecord("with-baseline-artifact", {
    attributes: {
      country: "uk",
      region: "uk",
      scope: "macro",
      simulation_year: 2027,
      function_call_id: "fc-with-baseline-artifact",
      baseline_artifact: "fixture-artifact",
      job_attempts: 2,
    },
  }),
  runSimulationLogRecord("api-v2-worker", {
    "operation.name": "v2_economy_simulation_execution",
    "service.name": "policyengine-v2-economy-us-worker",
    "service.version": "0.1.0",
    attributes: {
      modal_call_id: "fc-api-v2-worker",
      national_execution: "segmented",
    },
  }),
  runSimulationLogRecord("api-v2-uk-worker", {
    "operation.name": "v2_economy_simulation_execution",
    "service.name": "policyengine-v2-economy-uk-worker",
    attributes: {
      modal_call_id: "fc-api-v2-uk-worker",
    },
  }),
  runSimulationLogRecord("api-v2-coordinator", {
    "operation.name": "v2_economy_coordinator_execution",
    "service.name": "policyengine-v2-economy-coordinator",
    attributes: {
      country: "us",
      modal_call_id: "fc-api-v2-coordinator",
    },
  }),
  runSimulationLogRecord("api-v2-segment-worker", {
    "operation.name": "v2_economy_segment_execution",
    "service.name": "policyengine-v2-economy-us-segment-worker",
    attributes: {
      modal_call_id: "fc-api-v2-segment-worker",
    },
  }),
  runSimulationLogRecord("api-v2-household-worker", {
    "operation.name": "v2_household_execution",
    "service.name": "policyengine-v2-household-us-worker",
  }),
  runSimulationLogRecord("staging-run", {
    "deployment.environment.name": "staging",
  }),
  runSimulationLogRecord("started-record", {
    "event.name": "operation.started",
  }),
  runSimulationLogRecord("other-operation", {
    "operation.name": "run_simulation_segment",
  }),
  {
    ...runSimulationLogRecord("other-log"),
    logName: "projects/fixture-project/logs/another-log",
  },
];

function copiedRow(rows: BigQueryRow[], logEntryId: string) {
  return rows.find((row) => row.log_entry_id === logEntryId);
}

describe.skipIf(!BIGQUERY_TEST_PROJECT)("run-times weekly copy", () => {
  let copiedRows: BigQueryRow[] = [];

  beforeAll(() => {
    const sql = fillPlaceholder(
      fillPlaceholder(
        copySourceSql(),
        "`{{log_view}}`",
        logViewSubquery(FIXTURE_RECORDS),
      ),
      "{{log_name}}",
      FIXTURE_LOG_NAME,
    );
    copiedRows = runBigQuery(sql);
  }, 120_000);

  test("given a production run_simulation record then the copy keeps its fields", () => {
    const row = copiedRow(copiedRows, "api-v1-run");
    expect({
      finished_at: row?.finished_at,
      api: row?.api,
      operation_name: row?.operation_name,
      py_version: row?.py_version,
      outcome: row?.outcome,
      duration_seconds: row?.duration_seconds,
      country: row?.country,
      region: row?.region,
      scope: row?.scope,
      simulation_year: row?.simulation_year,
      segmented: row?.segmented,
      call_id: row?.call_id,
    }).toEqual({
      finished_at: "2026-11-10 10:00:00",
      api: "v1",
      operation_name: "run_simulation",
      py_version: "6.20.0",
      outcome: "success",
      duration_seconds: "148.5",
      country: "us",
      region: "us",
      scope: "macro",
      simulation_year: "2026",
      segmented: "true",
      call_id: "fc-api-v1-run",
    });
  });

  test("given the same log entry twice then the copy keeps one row", () => {
    expect(
      copiedRows.filter((row) => row.log_entry_id === "repeated-entry"),
    ).toHaveLength(1);
  });

  test("given a record with a baseline artifact then the copied attributes leave it out", () => {
    const row = copiedRow(copiedRows, "with-baseline-artifact");
    const attributes = JSON.parse(row?.attributes ?? "{}");
    expect(attributes.baseline_artifact).toBeUndefined();
    expect(attributes.job_attempts).toBe(2);
    expect(row?.simulation_year).toBe("2027");
  });

  test("given an API v2 worker record with the fallback version then the copy marks it API v2 with no .py version", () => {
    const row = copiedRow(copiedRows, "api-v2-worker");
    expect({
      api: row?.api,
      py_version: row?.py_version,
      country: row?.country,
      call_id: row?.call_id,
      segmented: row?.segmented,
    }).toEqual({
      api: "v2",
      py_version: null,
      country: "us",
      call_id: "fc-api-v2-worker",
      segmented: "true",
    });
  });

  test.each([
    [
      "coordinator",
      "api-v2-coordinator",
      "v2_economy_coordinator_execution",
      "policyengine-v2-economy-coordinator",
      "us",
    ],
    [
      "UK worker",
      "api-v2-uk-worker",
      "v2_economy_simulation_execution",
      "policyengine-v2-economy-uk-worker",
      "uk",
    ],
    [
      "US segment worker",
      "api-v2-segment-worker",
      "v2_economy_segment_execution",
      "policyengine-v2-economy-us-segment-worker",
      "us",
    ],
  ])(
    "given a record of API v2's %s then the copy marks it API v2 with its names and country",
    (_caller, logEntryId, operationName, serviceName, country) => {
      const row = copiedRow(copiedRows, logEntryId);
      expect({
        api: row?.api,
        operation_name: row?.operation_name,
        service_name: row?.service_name,
        country: row?.country,
      }).toEqual({
        api: "v2",
        operation_name: operationName,
        service_name: serviceName,
        country,
      });
    },
  );

  test("given staging records, start records, other operations and other logs then the copy leaves them out", () => {
    expect(copiedRows.map((row) => row.log_entry_id).sort()).toEqual(
      [
        "api-v1-run",
        "api-v2-coordinator",
        "api-v2-segment-worker",
        "api-v2-uk-worker",
        "api-v2-worker",
        "repeated-entry",
        "with-baseline-artifact",
      ].sort(),
    );
  });
});
