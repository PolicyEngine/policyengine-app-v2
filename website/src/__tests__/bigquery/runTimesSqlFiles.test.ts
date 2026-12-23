// @vitest-environment node
import { readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";

import {
  RUN_TIMES_SQL_DIRECTORY,
  apiV2SwitchTimesIn,
  readRunTimesFile,
} from "../helpers/bigQuery";

// Checks on the text of the run-times SQL that CI can run without BigQuery.
// The repository holds no project, dataset or log names: the files name them
// through {{placeholders}}, which README.md lists.

// API v2 hadn't begun serving production reports on 16 December 2026, when
// the summary began to hold the time it did.
const API_V2_SWITCH_NOT_BEFORE = "2026-12-16T00:00:00Z";

const SQL_FILE_NAMES = readdirSync(RUN_TIMES_SQL_DIRECTORY)
  .filter((fileName) => fileName.endsWith(".sql"))
  .sort();

/** The names that a SQL file compares the stored or logged operation with. */
function operationNamesIn(text: string): string[] {
  const textWithoutComments = text.replace(/--.*$/gm, "");
  const conditions = [
    ...textWithoutComments.matchAll(
      /(?:operation_name|'\$\."operation\.name"'\))\s+(?:=\s+('\w+')|IN\s+\(([^)]*)\))/g,
    ),
  ].map((match) => match[1] ?? match[2]);
  const names = conditions.flatMap((condition) =>
    [...condition.matchAll(/'(\w+)'/g)].map((name) => name[1]),
  );
  return [...new Set(names)];
}

function placeholdersIn(text: string): string[] {
  return [...new Set(text.match(/\{\{[a-z_]+\}\}/g) ?? [])].sort();
}

describe("run-times SQL files", () => {
  test("given the run-times folder then it holds the table, the weekly copy and the summary", () => {
    expect(SQL_FILE_NAMES).toEqual([
      "runs-table.sql",
      "summary.sql",
      "weekly-copy.sql",
    ]);
  });

  test("given the run-times SQL files then the README lists every placeholder they use", () => {
    const readme = readRunTimesFile("README.md");
    const undocumented = SQL_FILE_NAMES.flatMap((fileName) =>
      placeholdersIn(readRunTimesFile(fileName)),
    ).filter((placeholder) => !readme.includes(`\`${placeholder}\``));
    expect(undocumented).toEqual([]);
  });

  test("given the run-times SQL files then they name tables and logs only through placeholders, quoted or not", () => {
    const namedDirectly = SQL_FILE_NAMES.flatMap((fileName) => {
      const text = readRunTimesFile(fileName);
      const quotedNames = (text.match(/`[^`]*`/g) ?? []).filter(
        (name) => !/^`\{\{[a-z_]+\}\}`$/.test(name),
      );
      const logNames = text.match(/projects\/[a-z0-9-]+/g) ?? [];
      // An unquoted project.dataset.table or project:dataset.table after an
      // upper-case FROM, JOIN, INTO, MERGE or TABLE. A two-part name can't be
      // told from a column such as calls.finished_at, so it isn't checked.
      const unquotedTables = [
        ...text.matchAll(
          /\b(?:FROM|JOIN|INTO|MERGE|TABLE)\s+([a-z0-9][\w-]*(?::[\w-]+(?:\.[\w-]+)?|\.[\w-]+\.[\w-]+))/g,
        ),
      ].map((match) => match[1]);
      return [...quotedNames, ...logNames, ...unquotedTables].map(
        (name) => `${fileName}: ${name}`,
      );
    });
    expect(namedDirectly).toEqual([]);
  });

  test("given the README then it names no log except through a placeholder", () => {
    expect(
      readRunTimesFile("README.md").match(/projects\/[a-z0-9-]+/g),
    ).toBeNull();
  });

  test("given the summary query then it reads the runs table through its placeholder", () => {
    expect(placeholdersIn(readRunTimesFile("summary.sql"))).toEqual([
      "{{run_table}}",
    ]);
  });

  // The time of app v3's first production deployment that sends its reports
  // to API v2. Until that deployment the file held a placeholder after every
  // record, which this test failed on, so the summary couldn't be merged
  // without the real time.
  test("given the summary query then it holds the time API v2 began serving production reports, once, and that time has passed", () => {
    const switchTimes = apiV2SwitchTimesIn(readRunTimesFile("summary.sql"));
    expect(switchTimes).toHaveLength(1);
    const switchedAt = Date.parse(switchTimes[0]);
    expect(switchedAt).toBeGreaterThanOrEqual(
      Date.parse(API_V2_SWITCH_NOT_BEFORE),
    );
    expect(
      switchedAt,
      "summary.sql's api_v2_switch still holds its placeholder: set it to the time of app v3's first production deployment that sends its reports to API v2",
    ).toBeLessThanOrEqual(Date.now());
  });

  test("given the operations the summary counts then the weekly copy keeps the records of each", () => {
    const copiedOperations = operationNamesIn(
      readRunTimesFile("weekly-copy.sql"),
    );
    const countedOperations = operationNamesIn(readRunTimesFile("summary.sql"));
    // API v1's operation and API v2's.
    expect(countedOperations).toHaveLength(2);
    expect(copiedOperations).toEqual(expect.arrayContaining(countedOperations));
  });

  test("given the weekly copy then it reads the log view and writes the runs table through placeholders", () => {
    expect(placeholdersIn(readRunTimesFile("weekly-copy.sql"))).toEqual([
      "{{log_name}}",
      "{{log_view}}",
      "{{run_table}}",
    ]);
  });
});
