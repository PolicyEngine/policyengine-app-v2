import { describe, expect, test } from "vitest";

import { getPostsSorted } from "@/data/posts/postTransformers";
import { getPublishedReportRewriteUrl } from "@/lib/publishedReportRewrite";
import { postSlugs } from "../../../../app/src/data/posts/postSlugs";

const WEBSITE = "https://www.policyengine.org";
const APP = "https://app.policyengine.org";
const COUNTRIES = ["us", "uk"];

describe("postSlugs", () => {
  test("given every post then its name is the one the website serves it under", () => {
    expect([...postSlugs()].sort()).toEqual(
      getPostsSorted()
        .map((post) => post.slug)
        .sort(),
    );
  });
});

describe("getPublishedReportRewriteUrl", () => {
  test("given any post's name then the website keeps the address", () => {
    expect(postSlugs().length).toBeGreaterThan(200);
    const passedOn = COUNTRIES.flatMap((countryId) =>
      postSlugs().filter(
        (slug) =>
          getPublishedReportRewriteUrl(
            `${WEBSITE}/${countryId}/research/${slug}`,
          ) !== null,
      ),
    );

    expect(passedOn).toEqual([]);
  });

  test("given any post's name with a date in front then the website keeps the address", () => {
    const passedOn = COUNTRIES.flatMap((countryId) =>
      postSlugs().filter(
        (slug) =>
          getPublishedReportRewriteUrl(
            `${WEBSITE}/${countryId}/research/2024-05-06-${slug}`,
          ) !== null,
      ),
    );

    expect(passedOn).toEqual([]);
  });

  test.each(COUNTRIES)(
    "given a name that no post has under /%s then app v3 answers, with the same query",
    (countryId) => {
      expect(
        getPublishedReportRewriteUrl(
          `${WEBSITE}/${countryId}/research/no-such-report?run=70000000-0000-4000-8000-000000000001`,
        ),
      ).toBe(
        `${APP}/${countryId}/research/no-such-report?run=70000000-0000-4000-8000-000000000001`,
      );
    },
  );

  test.each([
    "/ng/research/no-such-report",
    "/us/research",
    "/us/research/",
    "/us/research/no-such-report/more",
    "/us/blog/no-such-report",
    "/us",
  ])("given %s then the website keeps the address", (path) => {
    expect(getPublishedReportRewriteUrl(`${WEBSITE}${path}`)).toBeNull();
  });
});
