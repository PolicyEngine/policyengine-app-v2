import { sqlString, sqlTimestamp } from "./bigQuery";

// Fixture rows for the run-times SQL tests: rows of the permanent runs table
// (website/bigquery/run-times/runs-table.sql) and records of the log view the
// weekly copy reads.

/** One row of the permanent runs table. */
export interface RunsTableRow {
  logEntryId: string;
  finishedAt: string;
  api: "v1" | "v2";
  operationName: string;
  serviceName: string | null;
  modalAppName: string | null;
  pyVersion: string | null;
  outcome: "success" | "error" | "interrupted" | null;
  durationSeconds: number | null;
  country: string | null;
  region: string | null;
  breakdown: string | null;
  scope: string | null;
  simulationYear: number | null;
  segmented: boolean | null;
  callId: string | null;
  observabilityId: string | null;
  simulationRole: string | null;
  executionMode: string | null;
  attributes: Record<string, unknown>;
  copiedAt: string;
}

export const FIRST_COPY_RAN_AT = "2026-12-07T03:00:00Z";

let nextRunNumber = 1;

/**
 * A successful UK-wide run_simulation call of API v1, with `changes` applied.
 * Its attributes always hold include_cliffs, which API v1 sends on every
 * economy request; `changes.attributes` adds to them (default: attempt 1).
 */
export function runsTableRow(changes: Partial<RunsTableRow>): RunsTableRow {
  const runNumber = nextRunNumber++;
  const { attributes = { job_attempts: 1 }, ...otherChanges } = changes;
  return {
    logEntryId: `log-entry-${runNumber}`,
    finishedAt: "2026-11-10T10:00:00Z",
    api: "v1",
    operationName: "run_simulation",
    serviceName: "policyengine-simulation-py6-16-0",
    modalAppName: "policyengine-simulation-py6-16-0",
    pyVersion: "6.16.0",
    outcome: "success",
    durationSeconds: 120,
    country: "uk",
    region: "uk",
    breakdown: null,
    scope: "macro",
    simulationYear: 2026,
    segmented: null,
    callId: `fc-call-${runNumber}`,
    observabilityId: `report-${runNumber}`,
    simulationRole: null,
    executionMode: null,
    copiedAt: FIRST_COPY_RAN_AT,
    ...otherChanges,
    attributes: { include_cliffs: false, ...attributes },
  };
}

/**
 * A successful record of an API v2 call that ran a whole UK-wide report: it
 * names its row of report_runs, `reportRunId`. `changes` apply as in
 * runsTableRow, and `changes.attributes` adds to the record's attributes.
 */
export function apiV2ReportRunRow(
  reportRunId: string,
  changes: Partial<RunsTableRow> = {},
): RunsTableRow {
  const { attributes = {}, ...otherChanges } = changes;
  const row = runsTableRow({
    api: "v2",
    operationName: "v2_economy_coordinator_execution",
    serviceName: "policyengine-v2-economy-coordinator",
    modalAppName: "policyengine-simulation-v2-py6-20-5",
    pyVersion: "6.20.5",
    durationSeconds: 300,
    executionMode: "authoritative",
    ...otherChanges,
  });
  return {
    ...row,
    attributes: {
      database_table: "report_runs",
      database_row_id: reportRunId,
      report_type: "single_year",
      ...attributes,
    },
  };
}

/** `row` as a request sent straight to the simulation gateway, not by API v1. */
export function sentStraightToGateway(row: RunsTableRow): RunsTableRow {
  const attributes = Object.fromEntries(
    Object.entries(row.attributes).filter(
      ([name]) => name !== "include_cliffs",
    ),
  );
  return { ...row, attributes };
}

function nullableString(value: string | null): string {
  return value === null ? "CAST(NULL AS STRING)" : sqlString(value);
}

function nullableNumber(value: number | null, type: string): string {
  return value === null ? `CAST(NULL AS ${type})` : `CAST(${value} AS ${type})`;
}

function nullableBoolean(value: boolean | null): string {
  return value === null ? "CAST(NULL AS BOOL)" : String(value).toUpperCase();
}

function runsTableRowStruct(row: RunsTableRow): string {
  return `STRUCT(
    ${sqlString(row.logEntryId)} AS log_entry_id,
    ${sqlTimestamp(row.finishedAt)} AS finished_at,
    ${sqlString(row.api)} AS api,
    ${sqlString(row.operationName)} AS operation_name,
    ${nullableString(row.serviceName)} AS service_name,
    ${nullableString(row.modalAppName)} AS modal_app_name,
    ${nullableString(row.pyVersion)} AS py_version,
    ${nullableString(row.outcome)} AS outcome,
    ${nullableNumber(row.durationSeconds, "FLOAT64")} AS duration_seconds,
    ${nullableString(row.country)} AS country,
    ${nullableString(row.region)} AS region,
    ${nullableString(row.breakdown)} AS breakdown,
    ${nullableString(row.scope)} AS scope,
    ${nullableNumber(row.simulationYear, "INT64")} AS simulation_year,
    ${nullableBoolean(row.segmented)} AS segmented,
    ${nullableString(row.callId)} AS call_id,
    ${nullableString(row.observabilityId)} AS observability_id,
    ${nullableString(row.simulationRole)} AS simulation_role,
    ${nullableString(row.executionMode)} AS execution_mode,
    PARSE_JSON(${sqlString(JSON.stringify(row.attributes))}) AS attributes,
    ${sqlTimestamp(row.copiedAt)} AS copied_at
  )`;
}

/** A subquery that stands in for the runs table. */
export function runsTableSubquery(rows: RunsTableRow[]): string {
  return `(SELECT * FROM UNNEST([\n${rows.map(runsTableRowStruct).join(",\n")}\n]))`;
}

/** One record of the log view, as the weekly copy reads it. */
export interface LogViewRecord {
  logName: string;
  insertId: string;
  timestamp: string;
  receiveTimestamp: string;
  jsonPayload: Record<string, unknown>;
}

export const FIXTURE_LOG_NAME = "projects/fixture-project/logs/fixture-log";

/** A production run_simulation completion record, with `payloadChanges` applied. */
export function runSimulationLogRecord(
  insertId: string,
  payloadChanges: Record<string, unknown> = {},
): LogViewRecord {
  return {
    logName: FIXTURE_LOG_NAME,
    insertId,
    timestamp: "2026-11-10T10:00:00Z",
    receiveTimestamp: "2026-11-10T10:00:02Z",
    jsonPayload: {
      "event.name": "operation.completed",
      "operation.name": "run_simulation",
      "deployment.environment.name": "main",
      "service.name": "policyengine-simulation-py6-20-0",
      "service.version": "6.20.0",
      outcome: "success",
      duration_ms: 148500,
      attributes: {
        country: "US",
        region: "us",
        scope: "macro",
        simulation_year: "2026",
        segmented: true,
        national_execution: "segmented",
        function_call_id: `fc-${insertId}`,
        observability_id: `report-${insertId}`,
        modal_app_name: "policyengine-simulation-py6-20-0",
        job_attempts: 1,
      },
      ...payloadChanges,
    },
  };
}

function logViewRecordStruct(record: LogViewRecord): string {
  return `STRUCT(
    ${sqlString(record.logName)} AS log_name,
    ${sqlString(record.insertId)} AS insert_id,
    ${sqlTimestamp(record.timestamp)} AS timestamp,
    ${sqlTimestamp(record.receiveTimestamp)} AS receive_timestamp,
    PARSE_JSON(${sqlString(JSON.stringify(record.jsonPayload))}) AS json_payload
  )`;
}

/** A subquery that stands in for the log view. */
export function logViewSubquery(records: LogViewRecord[]): string {
  return `(SELECT * FROM UNNEST([\n${records.map(logViewRecordStruct).join(",\n")}\n]))`;
}
