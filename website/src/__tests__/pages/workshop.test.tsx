import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import WorkshopContent from "../../app/[countryId]/events/iariw-2026/WorkshopContent";

const FORM_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLSfpfDAGrAeAD4yG1aupgZnJ6VecBGZIaCHqWuVCYRXxuEDWeA/viewform";

describe("workshop registration", () => {
  test("given the page then it holds no frame", () => {
    const { container } = render(<WorkshopContent />);
    expect(container.querySelector("iframe")).toBeNull();
  });

  test("given the registration link then it opens the form in a new tab", () => {
    render(<WorkshopContent />);
    const link = screen.getByRole("link", {
      name: "Open the registration form",
    });
    expect(link).toHaveAttribute("href", FORM_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  test("given the registration text then it says the form opens in a new tab", () => {
    const { container } = render(<WorkshopContent />);
    expect(container).toHaveTextContent("The form opens in a new tab.");
    expect(container).not.toHaveTextContent("does not load below");
  });
});
