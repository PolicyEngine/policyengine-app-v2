import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { describe, expect, test } from "vitest";

// PolicyEngine is leaving Open Collective, so a link to its collective or to
// PSL's would send donors to the wrong place. The slug must be the whole first
// path segment, so other collectives such as /pslmodels or /psl-other pass.
const COLLECTIVE_LINK =
  /opencollective\.com(?::\d+)?\/(?:policyengine|psl)(?![\w-])/i;

const REPO_ROOT = join(__dirname, "../../../..");
const TEXT_EXTENSIONS = new Set([
  ".html",
  ".ipynb",
  ".js",
  ".json",
  ".md",
  ".mdx",
  ".mjs",
  ".ts",
  ".tsx",
  ".txt",
  ".xml",
  ".yaml",
  ".yml",
]);

// This file holds sample links. git ls-files uses forward slashes on every OS.
const ALLOWED_FILES = new Set([
  relative(REPO_ROOT, __filename).split(sep).join("/"),
]);

// Tracked files only, so build output, ignored files and nested worktrees in a
// local checkout don't count. Symlinks are skipped; their targets are tracked.
function trackedTextFiles(): string[] {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter(
      (path) =>
        TEXT_EXTENSIONS.has(extname(path)) &&
        lstatSync(join(REPO_ROOT, path), { throwIfNoEntry: false })?.isFile(),
    );
}

describe("Open Collective links", () => {
  test("nothing links to PolicyEngine's or PSL's collective", () => {
    const files = trackedTextFiles();
    expect(files).toContain("website/src/app/[countryId]/donate/page.tsx");
    expect(files).toContain(
      "app/src/data/posts/articles/us-giving-tuesday-2025.md",
    );

    const offenders = files.filter(
      (path) =>
        !ALLOWED_FILES.has(path) &&
        COLLECTIVE_LINK.test(readFileSync(join(REPO_ROOT, path), "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  test("this file is the only allowed file, named as git lists it", () => {
    expect([...ALLOWED_FILES]).toEqual([
      "website/src/__tests__/content/open-collective-links.test.ts",
    ]);
  });

  test.each([
    "https://opencollective.com/policyengine",
    "(https://opencollective.com/psl)",
    "https://opencollective.com/psl/donate",
    "https://opencollective.com/policyengine?interval=month",
    "https://www.opencollective.com/policyengine",
    "https://opencollective.com:443/policyengine",
    "https://OpenCollective.com/PSL",
  ])("the pattern catches %s", (link) => {
    expect(COLLECTIVE_LINK.test(link)).toBe(true);
  });

  test.each([
    "https://opencollective.com/pslmodels",
    "https://opencollective.com/psl-other",
    "https://opencollective.com/policyengine_old",
    "https://opencollective.com/webpack",
  ])("the pattern allows %s", (link) => {
    expect(COLLECTIVE_LINK.test(link)).toBe(false);
  });
});
