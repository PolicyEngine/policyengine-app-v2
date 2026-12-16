import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

// Helpers for the tests of the run-times SQL in website/bigquery/run-times/.
// The tests that run SQL on BigQuery need a Google Cloud project to run their
// query jobs in, named by RUN_TIMES_BIGQUERY_PROJECT, and a `bq` login. They
// read only fixture rows written into the query, so BigQuery bills no bytes.
// CI has no BigQuery access, so it skips them.

export const RUN_TIMES_SQL_DIRECTORY = path.resolve(
  __dirname,
  "../../../bigquery/run-times",
);

/** The project the BigQuery tests run their query jobs in; unset skips them. */
export const BIGQUERY_TEST_PROJECT = process.env.RUN_TIMES_BIGQUERY_PROJECT;

export function readRunTimesFile(fileName: string): string {
  return readFileSync(path.join(RUN_TIMES_SQL_DIRECTORY, fileName), "utf8");
}

/** A result row as `bq --format=json` prints it: every value a string or null. */
export type BigQueryRow = Record<string, string | null>;

export function runBigQuery(sql: string): BigQueryRow[] {
  if (!BIGQUERY_TEST_PROJECT) {
    throw new Error("Set RUN_TIMES_BIGQUERY_PROJECT to run BigQuery tests");
  }
  const output = execFileSync(
    "bq",
    [
      `--project_id=${BIGQUERY_TEST_PROJECT}`,
      "--quiet",
      "query",
      "--use_legacy_sql=false",
      "--format=json",
      "--max_rows=100000",
    ],
    { input: sql, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  ).trim();
  return output === "" ? [] : (JSON.parse(output) as BigQueryRow[]);
}

/** A BigQuery string literal. */
export function sqlString(text: string): string {
  return `'${text.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/** A BigQuery timestamp literal from an ISO 8601 time in UTC. */
export function sqlTimestamp(isoTime: string): string {
  return `TIMESTAMP ${sqlString(isoTime)}`;
}

// summary.sql holds the time API v2 began serving production reports as one
// timestamp literal, `TIMESTAMP '...' AS switched_at`.
const API_V2_SWITCH_TIME_PATTERN = /TIMESTAMP '([^']*)' AS switched_at/g;

/** Every API v2 switch time a SQL file's text holds, as written. */
export function apiV2SwitchTimesIn(sql: string): string[] {
  return [...sql.matchAll(API_V2_SWITCH_TIME_PATTERN)].map(
    (match) => match[1],
  );
}

/**
 * The SQL with its API v2 switch time replaced by `isoTime`, so a test's
 * fixture rows fall on the side of the switch the test needs.
 */
export function withApiV2SwitchTime(sql: string, isoTime: string): string {
  return sql.replace(
    API_V2_SWITCH_TIME_PATTERN,
    `${sqlTimestamp(isoTime)} AS switched_at`,
  );
}

/** Replaces every use of a `{{name}}` placeholder in a SQL file's text. */
export function fillPlaceholder(
  sql: string,
  placeholder: string,
  replacement: string,
): string {
  return sql.split(placeholder).join(replacement);
}
