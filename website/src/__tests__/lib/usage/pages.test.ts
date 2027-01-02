import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import type { Surface } from "../../../lib/usage/contract";
import {
  APPROVED_PAGES,
  approvedPage,
  type ApprovedPage,
  isApprovedPage,
  NOT_COUNTED,
} from "../../../lib/usage/pages";

const www = "https://www.policyengine.org";
const app = "https://app.policyengine.org";
const examples: [string, string, Surface, ApprovedPage][] = [
  [www, "/us", "page", "website_home"],
  [www, "/ca/about", "page", "about"],
  [www, "/uk/research", "page", "research_index"],
  [www, "/uk/research/tax-changes", "article", "research_article"],
  [www, "/us/research/report-99", "published_report", "published_report"],
  [www, "/ng/ai", "page", "ai"],
  [www, "/il/ai-agents", "page", "ai_agents"],
  [www, "/us/brand", "page", "brand"],
  [www, "/us/brand/assets", "page", "brand"],
  [www, "/us/brand/design", "page", "brand"],
  [www, "/us/brand/writing", "page", "brand"],
  [www, "/us/citations", "page", "citations"],
  [www, "/us/dev-tools", "page", "developer_tools"],
  [www, "/us/dev-tools/api-status", "page", "developer_tools"],
  [www, "/us/dev-tools/deployments", "page", "developer_tools"],
  [www, "/us/dev-tools/run-times", "page", "developer_tools"],
  [www, "/us/donate", "page", "donate"],
  [www, "/us/events", "page", "events"],
  [www, "/us/events/iariw-2026", "page", "events"],
  [www, "/us/privacy", "page", "privacy"],
  [www, "/us/support", "page", "support"],
  [www, "/us/supporters", "page", "supporters"],
  [www, "/us/team", "page", "team"],
  [www, "/us/terms", "page", "terms"],
  [www, "/us/users", "page", "users"],
  [www, "/releases/1.2.3", "page", "release"],
  [app, "/us/build", "screen", "calculator_build"],
  [app, "/uk/reforms", "screen", "calculator_reforms"],
  [app, "/us/bills", "screen", "calculator_bills"],
  [app, "/us/households", "screen", "calculator_household"],
  [app, "/uk/households/new", "screen", "calculator_household"],
  [app, "/us/households/id-123", "screen", "calculator_household"],
  [app, "/us/report/private-42", "screen", "calculator_report"],
  [app, "/uk/report/bill/999", "screen", "calculator_report"],
];

const suffixes = ["", "/", "//", "?q=private", "#secret", "/extra/path"];

test.each(examples)("%s%s on %s gives %s", (origin, path, surface, page) => {
  expect(isApprovedPage(page)).toBe(true);
  for (const suffix of suffixes) {
    const pathname = path + suffix;
    const expected = suffix === "" || suffix === "/" ? page : null;
    expect(approvedPage({ origin, pathname, surface })).toBe(expected);
  }
});

test("examples reach exactly the fixed vocabulary", () => {
  const names = new Set(examples.map(([, , , page]) => page));
  expect([...names].sort()).toEqual([...APPROVED_PAGES].sort());
  for (const name of [null, ["ai"], "private-42", "about?q=x", "toString"]) {
    expect(isApprovedPage(name)).toBe(false);
  }
});

test("every page file is reached by an example or explicitly excluded", () => {
  const reached = new Set<string>();
  const files: string[] = [];
  for (const [origin, dir] of [
    [www, "website/src/app"],
    [app, "calculator-app/src/app"],
  ]) {
    const root = resolve(__dirname, "../../../../..", dir);
    const entries = readdirSync(root, { recursive: true, encoding: "utf8" });
    for (const file of entries) {
      if (file === "page.tsx" || file.endsWith("/page.tsx")) {
        files.push(dir + "/" + file);
      }
    }
    for (const [host, path] of examples) {
      if (host !== origin) continue;
      const matches = files.filter((file) => {
        if (!file.startsWith(dir + "/")) return false;
        const segments = file
          .slice(dir.length + 1)
          .split("/")
          .slice(0, -1)
          .filter((part) => !part.startsWith("("));
        const actual = path.slice(1).split("/");
        return (
          segments.length === actual.length &&
          segments.every(
            (part, i) => part.startsWith("[") || part === actual[i],
          )
        );
      });
      expect(matches, path).toHaveLength(1);
      reached.add(matches[0]);
    }
  }
  const excluded = NOT_COUNTED.map(({ file }) => file);
  expect([...reached, ...excluded].sort()).toEqual(files.sort());
});

const refused: [string, string, Surface][] = [
  [www, "/US", "page"],
  [www, "/xx/about", "page"],
  [www, "/us/About", "page"],
  [www, "us/about", "page"],
  [www, "/us//about", "page"],
  [www, "/us/constructor", "page"],
  [www, "/us/brand/unknown", "page"],
  [www, "/us/dev-tools/unknown", "page"],
  [www, "/us/events/other", "page"],
  [www, "/us/releases/1", "page"],
  [www, "/releases/", "page"],
  [www, "/us/research/private", "page"],
  [www, "/us/research/private", "screen"],
  [www, "/us/research/a%2Fb", "article"],
  [www, "/us/research/", "article"],
  [www, "/us/about", "published_report"],
  [www, "/us", "screen"],
  [www, "/us/build", "screen"],
  [www + ".example", "/us", "page"],
  [app, "/ca/build", "screen"],
  [app, "/us/build", "page"],
  [app, "/us/account", "screen"],
  [app, "/us/report/", "screen"],
  [app, "/us/report/bill/", "screen"],
  [app, "/us/report/id/publish", "screen"],
  [app, "/us/report/bill/id/publish", "screen"],
  [app, "/us/report/a%2fb", "screen"],
  [app, "/us/households/..", "screen"],
  [app, "/us/households/a/b", "screen"],
  [app, "/us/research/private", "published_report"],
  [www, "/us/embed/org-logos", "page"],
  [app, "/us/account/data", "screen"],
  [app, "/us/admin/users", "screen"],
  [app, "/us/admin/invitations", "screen"],
  [app, "/us/callback", "screen"],
  [app, "/us/invitations/accept", "screen"],
  [app, "/invitations/accept", "screen"],
];

test.each(refused)("refuses %s%s on %s", (origin, pathname, surface) => {
  expect(approvedPage({ origin, pathname, surface })).toBeNull();
});
