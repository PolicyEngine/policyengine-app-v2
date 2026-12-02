import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import postsData from "@/data/posts/posts.json";
import { findGaps, findMarkers } from "../helpers/postPlaceholders";

// A draft post holds [[FILL: ...]] where its figures go. A post goes public
// when its pull request merges, so these checks fail while one is left.

const ARTICLES = join(__dirname, "../../../../app/src/data/posts/articles");
const IMAGES = join(__dirname, "../../../../app/public/assets/posts");
const read = (file: string) => readFileSync(join(ARTICLES, file), "utf8");

describe("posts ready to publish", () => {
  test("no article holds a placeholder", () => {
    const left = readdirSync(ARTICLES)
      .filter((file) => file.endsWith(".md"))
      .map((file) => ({ file, markers: findMarkers(read(file)).length }))
      .filter(({ markers }) => markers > 0);
    expect(left).toEqual([]);
  });

  test("no posts.json entry holds a placeholder", () => {
    const left = postsData
      .filter((post) => findMarkers(JSON.stringify(post)).length > 0)
      .map((post) => post.filename);
    expect(left).toEqual([]);
  });

  test("the Scottish Budget 2027-28 briefing leaves no figure blank", () => {
    const briefing = read("uk-scottish-budget-2027-28-briefing.md");
    expect(findGaps(briefing)).toEqual([]);
    // A marker that lost its FILL, or a template's own token. The briefing
    // has no [[1]] footnotes or code.
    expect(briefing).not.toMatch(/\[\[|\{\{/);
  });

  test("the Scottish Budget 2027-28 briefing has its cover image", () => {
    const post = postsData.find(
      (p) => p.filename === "uk-scottish-budget-2027-28-briefing.md",
    );
    expect(existsSync(join(IMAGES, post!.image))).toBe(true);
  });
});

describe("findMarkers", () => {
  test.each([
    "[[FILL: poverty.ahc.2027.baseline_rate]]",
    "[[FILL]]",
    "[[fill: lower case]]",
    "[[ FILL: spaced]]",
    "[FILL: one bracket lost]",
    "[[FILL: closing brackets lost",
    "FILL: no brackets",
    "**[[FILL: in bold]]**",
    '{ "name": "[[FILL: in a chart]]" }',
    "**[CHECK: the sign in decile 3]**",
    "**[Pending the model run]**",
  ])("finds %s", (text) => {
    expect(findMarkers(`Before ${text} after`)).toHaveLength(1);
  });

  test("leaves footnote links and ordinary words alone", () => {
    expect(
      findMarkers(
        "See [[1]](https://example.com) and [Pending bills](/us). We fill the gap.",
      ),
    ).toEqual([]);
  });
});

describe("findGaps", () => {
  const chart = (row: object) =>
    `\`\`\`chart\n${JSON.stringify({
      type: "bar",
      title: "Figure 1",
      xKey: "decile",
      series: [{ key: "a", name: "A" }],
      data: [{ decile: "1", a: 2 }, row],
    })}\n\`\`\`\n`;

  test("passes a filled chart", () => {
    expect(findGaps(chart({ decile: "2", a: 0 }))).toEqual([]);
  });

  test("finds a chart row with no value", () => {
    expect(findGaps(chart({ decile: "2" }))).toEqual([
      "Figure 1: no value at 2",
    ]);
  });

  test("accepts a missing value whose label says it is withheld", () => {
    expect(findGaps(chart({ decile: "2 (withheld)" }))).toEqual([]);
  });

  test("finds an empty table cell, but not an empty header", () => {
    const table = (row: string) =>
      `|  | 2027-28 | 2028-29 |\n| - | -: | -: |\n${row}\n`;
    expect(findGaps(table("| Measure | −1 |  |"))).toEqual([
      'table row "Measure": an empty cell',
    ]);
    expect(findGaps(table("| Measure | −1 | withheld |"))).toEqual([]);
    expect(findGaps(table("|  | −1 | 0 |"))).toHaveLength(1);
  });
});
