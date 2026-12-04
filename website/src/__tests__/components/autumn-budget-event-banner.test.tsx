import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import AutumnBudgetEventBanner from "@/components/home/AutumnBudgetEventBanner";
import { appZoneRewrites } from "@/data/appZoneRoutes";

const MILBURN_LINK_NAME = /milburn review/i;

describe("AutumnBudgetEventBanner", () => {
  test("links the UK home page to the Scottish Budget dashboard, which an app zone serves", () => {
    render(<AutumnBudgetEventBanner countryId="uk" />);

    const link = screen.getByRole("link", {
      name: /dashboard of the Scottish Budget 2027-28/i,
    });
    expect(link).toHaveAttribute("href", "/uk/budgets/scottish-2027-28");
    expect(appZoneRewrites.map((route) => route.source)).toContain(
      "/uk/budgets/scottish-2027-28",
    );
  });

  test("links the UK home page to the Milburn review dashboard, which an app zone serves", () => {
    render(<AutumnBudgetEventBanner countryId="uk" />);

    const link = screen.getByRole("link", {
      name: /dashboard of the milburn review/i,
    });
    expect(link).toHaveAttribute("href", "/uk/milburn-review");
    expect(appZoneRewrites.map((route) => route.source)).toContain(
      "/uk/milburn-review",
    );
  });

  test("links the Milburn review's briefing beside its dashboard", () => {
    render(<AutumnBudgetEventBanner countryId="uk" />);

    expect(
      screen.getByRole("link", { name: /briefing on the milburn review/i }),
    ).toHaveAttribute("href", "/uk/research/uk-milburn-review-briefing");
  });

  test("keeps the Budget dashboard's link beside the Milburn review's", () => {
    render(<AutumnBudgetEventBanner countryId="uk" />);

    expect(
      screen.getByRole("link", { name: /analysis of Autumn Budget 2026/i }),
    ).toHaveAttribute("href", "/uk/budgets/autumn-2026");
  });

  test("gives each its own row, in its own colour: the Scottish Budget, the Milburn review, the Autumn Budget", () => {
    render(<AutumnBudgetEventBanner countryId="uk" />);

    const rows = [
      "scottish-budget-banner",
      "milburn-banner",
      "budget-banner",
    ].map((id) => screen.getByTestId(id));
    expect([...screen.getByTestId("event-banner").children]).toEqual(rows);
    expect(new Set(rows.map((row) => row.style.background)).size).toBe(3);
    for (const [name, row] of [
      [/scottish budget/i, rows[0]],
      [MILBURN_LINK_NAME, rows[1]],
      [/autumn budget/i, rows[2]],
    ] as const) {
      for (const link of screen.getAllByRole("link", { name })) {
        expect(row).toContainElement(link);
      }
    }
  });

  // Voice control matches a link by its visible text, so each aria-label
  // starts with it.
  test("starts every link's aria-label with its visible text", () => {
    render(<AutumnBudgetEventBanner countryId="uk" />);

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(5);
    for (const link of links) {
      const visible = link.textContent!.replace("→", "").trim().toLowerCase();
      const label = link.getAttribute("aria-label")!.toLowerCase();
      expect(label.slice(0, visible.length)).toBe(visible);
    }
  });

  test.each(["us", "ca"])(
    "given the %s home page then it shows nothing",
    (countryId) => {
      const { container } = render(
        <AutumnBudgetEventBanner countryId={countryId} />,
      );

      expect(container).toBeEmptyDOMElement();
    },
  );
});
