import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { SegmentedControl } from "@/components/ui";

const VIEW_OPTIONS = [
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
];

// Radix tabs become active on mouse down, so the tests press them with
// fireEvent.mouseDown.

describe("SegmentedControl", () => {
  test("given options then each is a tab and the chosen one is selected", () => {
    // When
    render(
      <SegmentedControl
        value="month"
        onValueChange={() => {}}
        options={VIEW_OPTIONS}
      />,
    );

    // Then
    const options = within(screen.getByRole("tablist")).getAllByRole("tab");
    expect(options.map((option) => option.textContent)).toEqual([
      "Weekly",
      "Monthly",
    ]);
    expect(screen.getByRole("tab", { name: "Monthly" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("given another option is pressed then its value is passed on", () => {
    // Given
    const handleValueChange = vi.fn();
    render(
      <SegmentedControl
        value="week"
        onValueChange={handleValueChange}
        options={VIEW_OPTIONS}
      />,
    );

    // When
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Monthly" }));

    // Then
    expect(handleValueChange).toHaveBeenCalledWith("month");
  });
});
