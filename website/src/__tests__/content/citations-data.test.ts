import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { isCitationCategory } from "@/data/citationCategories";
import citationsData from "@/data/citations.json";

// citations.json lives in app/src/data and feeds the citations page, which
// draws one section per category. A citation without a known category would
// not appear on the page at all.

interface CitationEntry {
  title: string;
  outlet: string;
  date: string;
  url: string;
  image: string;
  tags: string[];
  category?: unknown;
}

const citations = citationsData as CitationEntry[];
const imageDir = path.resolve(
  __dirname,
  "../../../../app/public/assets/citations",
);

function duplicates(values: string[]): string[] {
  return [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];
}

describe("citations.json", () => {
  test("every citation has a known category", () => {
    const uncategorised = citations
      .filter((c) => !isCitationCategory(c.category))
      .map((c) => c.url);
    expect(uncategorised).toEqual([]);
  });

  test("citation URLs are unique", () => {
    expect(duplicates(citations.map((c) => c.url))).toEqual([]);
  });

  test("every citation image exists", () => {
    const missing = citations
      .map((c) => c.image)
      .filter((image) => !existsSync(path.join(imageDir, image)));
    expect(missing).toEqual([]);
  });

  test("every citation date is a real YYYY-MM-DD date", () => {
    const invalid = citations
      .map((c) => c.date)
      .filter(
        (date) =>
          !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)),
      );
    expect(invalid).toEqual([]);
  });
});
