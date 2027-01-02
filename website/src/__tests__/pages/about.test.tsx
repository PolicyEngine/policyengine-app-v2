import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import AboutPage, { generateMetadata } from "@/app/[countryId]/about/page";
import sitemap from "@/app/sitemap";
import { getSupportersWithTotals } from "@/data/supporters";
import { buildLlmsFile } from "@/lib/llmsTxt";

// The sitemap also lists the reports published on API v2. These tests never
// send a request.
vi.mock("@/lib/publishedReports", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/publishedReports")>()),
  readPublishedReports: async () => [],
}));

const params = (countryId: string) => Promise.resolve({ countryId });

describe("about page", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  test.each([
    ["us", /^United States/],
    ["uk", /^United Kingdom/],
  ])(
    "given %s then its own legal status comes first and both appear",
    async (countryId, first) => {
      render(await AboutPage({ params: params(countryId) }));
      const status = screen
        .getAllByText(/^United (States|Kingdom)\.$/)
        .map((element) => element.parentElement?.textContent);
      expect(status[0]).toMatch(first);
      expect(status.join(" ")).toContain("501(c)(3) public charity");
      expect(status.join(" ")).toContain("number 1210532");
    },
  );

  test("given the supporters data then the page names its three largest", async () => {
    render(await AboutPage({ params: params("us") }));
    for (const { supporter } of getSupportersWithTotals().slice(0, 3)) {
      expect(document.body.textContent).toContain(supporter.name);
    }
  });

  test("given a country without its own model then links go to the US pages", async () => {
    render(await AboutPage({ params: params("ca") }));
    expect(screen.getByRole("link", { name: "how it works" })).toHaveAttribute(
      "href",
      "/us/model",
    );
    expect(screen.getByRole("link", { name: "our research" })).toHaveAttribute(
      "href",
      "/us/research",
    );
    expect(
      (await generateMetadata({ params: params("ca") })).alternates,
    ).toEqual({ canonical: "https://www.policyengine.org/us/about" });
  });

  test("given the sitemap and llms.txt then both list the page", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toContain("https://www.policyengine.org/uk/about");
    expect(urls).toContain(
      "https://www.policyengine.org/us/model/rules/coverage",
    );
    const llms = buildLlmsFile("llms.txt");
    for (const country of ["us", "uk"]) {
      for (const page of [
        "about",
        "model",
        "model/rules/coverage",
        "model/data/pipeline",
        "model/behavioral",
        "model/data/validation",
      ]) {
        expect(llms).toContain(
          `](https://www.policyengine.org/${country}/${page})`,
        );
      }
    }
  });
});
