// @vitest-environment node
import { PublicApiUnavailableError } from "@policyengine/public-api-forwarding";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { revalidate as researchPageRevalidate } from "@/app/[countryId]/research/page";
import sitemap, { revalidate as sitemapRevalidate } from "@/app/sitemap";
import { websitePublicApi } from "@/lib/publicApi/forwarder";
import { PUBLISHED_REPORTS_REVALIDATE_SECONDS } from "@/lib/publishedReports";
import {
  listingAnswer,
  publishedReportCard,
} from "../helpers/publishedReports";

const REPORT_URL =
  "https://www.policyengine.org/us/research/expanding-the-child-tax-credit";

describe("sitemap's published reports", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("given one published report then the sitemap lists its address, dated when its results last changed", async () => {
    // Given
    vi.spyOn(websitePublicApi, "fetchFromServer").mockImplementation(
      async (request) =>
        listingAnswer(
          request.query?.get("country_id") === "us"
            ? [publishedReportCard()]
            : [],
        ),
    );

    // When
    const entries = await sitemap();

    // Then
    expect(entries.filter((entry) => entry.url === REPORT_URL)).toEqual([
      {
        url: REPORT_URL,
        lastModified: "2026-12-18T15:04:05Z",
        changeFrequency: "monthly",
        priority: 0.7,
      },
    ]);
  });

  test("given API v1 doesn't answer then the sitemap lists the posts and no report", async () => {
    // Given
    vi.spyOn(websitePublicApi, "fetchFromServer").mockRejectedValue(
      new PublicApiUnavailableError(
        "The Public API could not be reached.",
        502,
        "unreachable",
      ),
    );

    // When
    const entries = await sitemap();

    // Then
    expect(entries.some((entry) => entry.url === REPORT_URL)).toBe(false);
    expect(
      entries.filter((entry) => entry.url.includes("/research/")).length,
    ).toBeGreaterThan(100);
  });
});

describe("how often the published reports are read again", () => {
  test("given the research page and the sitemap then Next.js regenerates each as often as it reads the list again: every 5 minutes", () => {
    // Then
    expect(PUBLISHED_REPORTS_REVALIDATE_SECONDS).toBe(300);
    expect(researchPageRevalidate).toBe(PUBLISHED_REPORTS_REVALIDATE_SECONDS);
    expect(sitemapRevalidate).toBe(PUBLISHED_REPORTS_REVALIDATE_SECONDS);
  });
});
