// @vitest-environment node
import { PublicApiUnavailableError } from "@policyengine/public-api-forwarding";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import sitemap from "@/app/sitemap";
import { websitePublicApi } from "@/lib/publicApi/forwarder";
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
