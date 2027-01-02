import { describe, expect, test } from "vitest";
import { getPostsSorted } from "@/data/posts/postTransformers";
import { getArticleContent } from "@/lib/articles";

// Finds [text](undefined), and [text](example.org/page), a site's name without
// https://. A browser reads both as a page under /<country>/research/.
// A file or folder, such as chart.png or v1.2/guide, can look like a site's
// name, so this goes by the site endings below, which most of our posts' links
// have. It misses sites with other endings, HTML links and reference-style ones.
const UNDEFINED_OR_NO_HTTPS =
  /\]\((undefined|[\w.-]+\.(?:org|com|net|gov|edu|uk|scot|io|app)(?:[/?#\s][^)]*)?)\)/gi;

describe("links in the articles", () => {
  test.each([
    "[name](undefined)",
    "[site](example.io)",
    "[site](example.org?x=1)",
    "[site](example.org/page)",
  ])("given %s then the check finds it", (link) => {
    expect(link.match(UNDEFINED_OR_NO_HTTPS)).not.toBeNull();
  });

  test.each([
    "[site](https://example.org)",
    "[file](notes.pdf)",
    "![image](chart.png)",
    "[folder](v1.2/guide)",
  ])("given %s then the check lets it pass", (link) => {
    expect(link.match(UNDEFINED_OR_NO_HTTPS)).toBeNull();
  });

  test("given every post then the check finds no broken link", () => {
    const broken = getPostsSorted().flatMap(({ filename }) =>
      [...getArticleContent(filename).matchAll(UNDEFINED_OR_NO_HTTPS)].map(
        ([, target]) => `${filename}: ${target}`,
      ),
    );

    expect(broken).toEqual([]);
  });

  test("given the TRAFWA post then nothing in it links to its retired calculator", () => {
    expect(getArticleContent("trafwa-ctc.md")).not.toContain(
      "trafwa-ctc-calculator",
    );
  });
});
