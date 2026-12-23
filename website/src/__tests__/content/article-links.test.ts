import { describe, expect, test } from "vitest";
import { getPostsSorted } from "@/data/posts/postTransformers";
import { getArticleContent } from "@/lib/articles";

// A browser reads both of these as a page under /<country>/research/.
const UNDEFINED_OR_NO_HTTPS =
  /\]\((undefined|(?:[\w-]+\.)+(?:org|com|net|gov|uk)(?:\/[^)]*)?)\)/g;

describe("links in the articles", () => {
  test("given every post then no link goes to undefined or leaves out https://", () => {
    const broken = getPostsSorted().flatMap(({ filename }) =>
      [...getArticleContent(filename).matchAll(UNDEFINED_OR_NO_HTTPS)].map(
        ([, target]) => `${filename}: ${target}`,
      ),
    );

    expect(broken).toEqual([]);
  });

  test("given the TRAFWA post then it doesn't link to its calculator on the old app's host", () => {
    expect(getArticleContent("trafwa-ctc.md")).not.toContain(
      "legacy.policyengine.org/us/trafwa-ctc-calculator",
    );
  });
});
