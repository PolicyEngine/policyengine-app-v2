// @vitest-environment node
import { readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { RUN_TIMES_SQL_DIRECTORY, readRunTimesFile } from "../helpers/bigQuery";

// Checks on the text of the run-times SQL that CI can run without BigQuery.
// The repository holds no project, dataset or log names: the files name them
// through {{placeholders}}, which README.md lists.

const SQL_FILE_NAMES = readdirSync(RUN_TIMES_SQL_DIRECTORY)
  .filter((fileName) => fileName.endsWith(".sql"))
  .sort();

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
      // JSON paths such as '$."service.name"' hold dotted keys, not tables.
      const withoutJsonPaths = text.replace(/'\$[^']*'/g, "''");
      const dottedNames =
        withoutJsonPaths.match(/\b[a-z][\w-]*\.[a-z_]\w*\.[a-z_]\w*\b/gi) ?? [];
      return [...quotedNames, ...logNames, ...dottedNames].map(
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

  test("given the weekly copy then it reads the log view and writes the runs table through placeholders", () => {
    expect(placeholdersIn(readRunTimesFile("weekly-copy.sql"))).toEqual([
      "{{log_name}}",
      "{{log_view}}",
      "{{run_table}}",
    ]);
  });
});
