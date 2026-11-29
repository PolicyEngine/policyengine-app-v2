import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { extname, join, posix, relative, sep, win32 } from "node:path";
import { describe, expect, test } from "vitest";

// PolicyEngine is leaving Open Collective, so a link to its collective or to
// PSL's would send donors to the wrong place.
const BANNED_COLLECTIVES = new Set(["policyengine", "psl"]);

// A link to opencollective.com or a subdomain, with or without a scheme, up to
// whitespace, a quote or a bracket.
const OPEN_COLLECTIVE_LINK =
  /(?<![\w.-])(?:https?:\/\/)?(?:[\w-]+\.)*opencollective\.com(?::\d+)?(?:\/[^\s"'`<>()[\]{}]*)?/gi;

// The collective a link leads to, the way Open Collective resolves it: the
// first path segment, or the one after /embed. Its router trims hyphens from
// the ends of that segment and redirects, so /psl- leads to /psl.
function collectiveSlug(link: string): string | undefined {
  const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments[0]?.toLowerCase() === "embed") {
    segments.shift();
  }
  return segments[0]
    ?.toLowerCase()
    .replace(/[.,;:!?]+$/, "")
    .replace(/^-+|-+$/g, "");
}

function bannedCollectiveLinks(text: string): string[] {
  return [...text.matchAll(OPEN_COLLECTIVE_LINK)]
    .map((match) => match[0])
    .filter((link) => BANNED_COLLECTIVES.has(collectiveSlug(link) ?? ""));
}

// git ls-files names paths with forward slashes on every OS.
function toGitPath(path: string, separator: string): string {
  return path.split(separator).join(posix.sep);
}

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

// This file holds sample links.
const ALLOWED_FILES = new Set([
  toGitPath(relative(REPO_ROOT, __filename), sep),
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
        bannedCollectiveLinks(readFileSync(join(REPO_ROOT, path), "utf8"))
          .length > 0,
    );
    expect(offenders).toEqual([]);
  });

  test("this file is the only allowed file, named as git lists it", () => {
    expect([...ALLOWED_FILES]).toEqual([
      "website/src/__tests__/content/open-collective-links.test.ts",
    ]);
  });

  test("Windows paths become git paths", () => {
    expect(
      toGitPath(
        win32.relative("C:\\repo", "C:\\repo\\website\\src\\x.test.ts"),
        win32.sep,
      ),
    ).toBe("website/src/x.test.ts");
  });

  test.each([
    "https://opencollective.com/policyengine",
    "[donate](https://opencollective.com/psl)",
    '<a href="https://opencollective.com/policyengine">',
    "https://opencollective.com/psl/donate",
    "https://opencollective.com/policyengine?interval=month",
    "https://opencollective.com/policyengine#contribute",
    "http://www.opencollective.com/policyengine",
    "https://opencollective.com:443/policyengine",
    "https://OpenCollective.com/PSL",
    "https://opencollective.com/psl-",
    "https://opencollective.com/-policyengine",
    "https://opencollective.com/embed/policyengine/donate",
    "see opencollective.com/psl.",
  ])("flags %s", (text) => {
    expect(bannedCollectiveLinks(text)).toHaveLength(1);
  });

  test.each([
    "https://opencollective.com/pslmodels",
    "https://opencollective.com/psl-other",
    "https://opencollective.com/policyengine_old",
    "https://opencollective.com/webpack",
    "https://opencollective.com/webpack#opencollective.com:443/psl",
    "https://opencollective.com/webpack?ref=opencollective.com/psl",
    "https://notopencollective.com/psl",
    "https://opencollective.com",
    "We left Open Collective in 2026.",
  ])("allows %s", (text) => {
    expect(bannedCollectiveLinks(text)).toEqual([]);
  });
});
