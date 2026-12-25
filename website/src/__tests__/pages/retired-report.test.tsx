import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import RetiredReportPage, {
  metadata,
} from "../../app/[countryId]/retired-report/page";

async function renderPage(countryId: string) {
  render(await RetiredReportPage({ params: Promise.resolve({ countryId }) }));
}

describe("RetiredReportPage", () => {
  test.each([
    ["us", "Open the US calculator", "https://app.policyengine.org/us"],
    ["uk", "Open the UK calculator", "https://app.policyengine.org/uk"],
  ])(
    "given %s then it says the old link no longer works and links to that country's calculator",
    async (countryId, linkName, calculatorUrl) => {
      await renderPage(countryId);

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        "This older link no longer works",
      );
      expect(screen.getByRole("link", { name: linkName })).toHaveAttribute(
        "href",
        calculatorUrl,
      );
    },
  );

  test("given a country the calculator doesn't offer then it links to no calculator", async () => {
    await renderPage("ca");

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  test("given its metadata then it has its own description and stays out of search engines", () => {
    expect(metadata.description).toContain("earlier version of PolicyEngine");
    expect(metadata.robots).toEqual({ index: false });
  });
});
