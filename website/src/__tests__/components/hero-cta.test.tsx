import { fireEvent, render, screen } from "@testing-library/react";
import { getContrast } from "polished";
import { describe, expect, test } from "vitest";

import HeroCTA from "@/components/home/HeroCTA";
import ActionButton from "@/components/static/ActionButton";
import { colors } from "@/designTokens";
import { getToolsMenu } from "@/lib/toolsMenu";

describe("HeroCTA", () => {
  // The calculator's country root sends each country to its current
  // entry page (app v3's Build for the US, the reports list for the UK).
  test.each(["us", "uk"])(
    "links %s to the calculator's country root",
    (countryId) => {
      render(<HeroCTA countryId={countryId} />);

      expect(
        screen.getByRole("link", { name: "Enter PolicyEngine" }),
      ).toHaveAttribute("href", `https://app.policyengine.org/${countryId}`);
    },
  );

  test.each(["us", "uk"])(
    "links %s to the same place as the Tools menu's main app row",
    (countryId) => {
      render(<HeroCTA countryId={countryId} />);

      expect(
        screen.getByRole("link", { name: "Enter PolicyEngine" }),
      ).toHaveAttribute("href", getToolsMenu(countryId)[0].href);
    },
  );

  test.each(["ca", "ng", "il"])(
    "given the %s home page, a country the calculator does not offer, then there is no calculator button",
    (countryId) => {
      render(<HeroCTA countryId={countryId} />);

      expect(
        screen.queryByRole("link", { name: "Enter PolicyEngine" }),
      ).not.toBeInTheDocument();
    },
  );

  test.each(["hero", "secondary"])(
    "%s action meets AA at rest and darkens on hover",
    (kind) => {
      render(
        kind === "hero" ? (
          <HeroCTA countryId="us" />
        ) : (
          <ActionButton text="Read" href="/us" variant="secondary" />
        ),
      );
      const link = screen.getByRole("link");
      const checkContrast = () => {
        const { color, backgroundColor } = getComputedStyle(link);
        expect(getContrast(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
      };
      checkContrast();
      fireEvent.mouseEnter(link);
      checkContrast();
      expect(link).toHaveStyle({ backgroundColor: colors.primary[700] });
      fireEvent.mouseLeave(link);
      expect(link).toHaveStyle({ backgroundColor: colors.primary[600] });
    },
  );
});
