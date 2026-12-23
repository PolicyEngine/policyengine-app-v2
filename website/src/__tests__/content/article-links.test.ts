import { describe, expect, test } from "vitest";
import { getPostsSorted } from "@/data/posts/postTransformers";
import { getArticleContent } from "@/lib/articles";

// Finds [text](undefined) and links that start with a site's name, such as
// [text](example.org/page). A browser reads both as a page under
// /<country>/research/. It reads the post's text, so it doesn't find HTML or
// reference-style links.
const UNDEFINED_OR_NO_HTTPS = /\]\((undefined|[^):/?#\s]*\w\.\w[^)]*)\)/g;

describe("links in the articles", () => {
  test("given every post then no [text](address) link goes to undefined or to a site's name without https://", () => {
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
