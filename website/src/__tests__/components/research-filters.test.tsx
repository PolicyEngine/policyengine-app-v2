import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getContrast } from "polished";

import { ResearchFilters } from "@/app/[countryId]/research/ResearchClient";

const noop = () => {};

const authors = Array.from({ length: 20 }, (_, index) => ({
  key: `author-${index}`,
  name: `Author ${index}`,
}));

function renderFilters(onTypesChange = noop, selectedTypes: string[] = []) {
  return render(
    <ResearchFilters
      searchQuery=""
      onSearchChange={noop}
      onSearchSubmit={noop}
      selectedTopics={[]}
      onTopicsChange={noop}
      selectedLocations={[]}
      onLocationsChange={noop}
      selectedAuthors={[]}
      onAuthorsChange={noop}
      selectedTypes={selectedTypes}
      onTypesChange={onTypesChange}
      availableAuthors={authors}
      countryId="us"
    />,
  );
}

describe("ResearchFilters", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 700,
      writable: true,
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      bottom: 0,
      height: 0,
      left: 0,
      right: 0,
      top: 100,
      width: 0,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("bounds a long expanded section and scrolls its contents", async () => {
    renderFilters();

    const authorHeader = screen.getByRole("button", { name: "Author" });
    fireEvent.click(authorHeader);

    const authorSection = authorHeader.parentElement;
    const filterStack = authorSection?.parentElement;
    const authorContent = authorHeader.nextElementSibling;

    expect(authorSection).toHaveStyle({
      display: "flex",
      flexDirection: "column",
      flexShrink: "1",
      minHeight: "0",
    });
    expect(authorContent).toHaveStyle({
      flex: "1 1 auto",
      minHeight: "0",
      overflowY: "auto",
    });
    await waitFor(() =>
      expect(filterStack).toHaveStyle({ maxHeight: "580px" }),
    );

    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 600,
      writable: true,
    });
    fireEvent(window, new Event("resize"));

    await waitFor(() =>
      expect(filterStack).toHaveStyle({ maxHeight: "480px" }),
    );
  });

  test("keeps collapsed section headers from shrinking", () => {
    renderFilters();

    fireEvent.click(screen.getByRole("button", { name: "Author" }));

    const typeSection = screen.getByRole("button", {
      name: "Type",
    }).parentElement;
    expect(typeSection).toHaveStyle({ flexShrink: "0" });
  });

  test.each(["Type", "Topic", "Location", "Author"])(
    "%s options each expose one named checkbox",
    (section) => {
      renderFilters();
      fireEvent.click(screen.getByRole("button", { name: section }));
      for (const box of screen.getAllByRole("checkbox")) {
        const row = box.parentElement!;
        expect(box).toHaveAccessibleName(row.textContent!);
        expect(row.closest('button, [role="button"]')).toBeNull();
        expect(row.querySelectorAll('[role="checkbox"]')).toHaveLength(1);
        expect(box.tabIndex).toBe(0);
      }
    },
  );

  test("label click and Space each toggle a type once", async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    renderFilters(change);
    await user.click(screen.getByRole("button", { name: "Type" }));
    await user.click(screen.getByText("Article"));
    expect(change).toHaveBeenCalledExactlyOnceWith(["article"]);
    change.mockClear();
    screen.getByRole("checkbox", { name: "Article" }).focus();
    await user.keyboard(" ");
    expect(change).toHaveBeenCalledExactlyOnceWith(["article"]);
  });
});

test.each(["article", "interactive"])(
  "the selected filter count for %s meets AA for normal text",
  (type) => {
    renderFilters(noop, [type]);
    const { color, backgroundColor } = getComputedStyle(screen.getByText("1"));
    expect(getContrast(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
  },
);
