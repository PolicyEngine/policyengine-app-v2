import { render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/us"),
  useRouter: vi.fn(() => ({ push: vi.fn(), replace: vi.fn() })),
}));

// Five US records across three categories, plus one UK record, so the tests
// can check section order, date order and that empty sections are left out.
vi.mock("@/data/citations.json", () => ({
  default: [
    {
      title: "Older think tank brief",
      outlet: "Example Institute",
      date: "2024-03-01",
      url: "https://example.org/older-brief",
      image: "older-brief.jpg",
      tags: ["us", "policy"],
      category: "think-tank",
    },
    {
      title: "Newer think tank brief",
      outlet: "Example Institute",
      date: "2026-03-01",
      url: "https://example.org/newer-brief",
      image: "newer-brief.jpg",
      tags: ["us", "policy"],
      category: "think-tank",
    },
    {
      title: "Agency working paper",
      outlet: "Example Agency",
      date: "2025-06-01",
      url: "https://example.gov/working-paper",
      image: "working-paper.jpg",
      tags: ["us", "tax"],
      category: "government",
    },
    {
      title: "Featured news story",
      outlet: "Example Times",
      date: "2026-05-01",
      url: "https://example.com/story",
      image: "story.jpg",
      tags: ["us", "tax"],
      category: "news",
      featured: true,
    },
    {
      title: "UK university paper",
      outlet: "Example University",
      date: "2026-01-01",
      url: "https://example.ac.uk/paper",
      image: "paper.jpg",
      tags: ["uk", "policy"],
      category: "research",
    },
  ],
}));

import CitationsClient from "../../app/[countryId]/citations/CitationsClient";

function sectionHeadings(): string[] {
  return screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent ?? "");
}

describe("CitationsClient", () => {
  test("given US citations then it shows a section per category in order and leaves out empty ones", () => {
    render(<CitationsClient countryId="us" />);

    expect(sectionHeadings()).toEqual([
      "Government",
      "Think tanks and nonprofits",
      "News and media",
    ]);
  });

  test("given a section then its cards are sorted newest first", () => {
    render(<CitationsClient countryId="us" />);

    const section = screen.getByRole("region", {
      name: "Think tanks and nonprofits",
    });
    const titles = within(section)
      .getAllByRole("link")
      .map((link) => link.textContent ?? "");
    expect(titles[0]).toContain("Newer think tank brief");
    expect(titles[1]).toContain("Older think tank brief");
  });

  test("given a featured citation then it also appears in its category section", () => {
    render(<CitationsClient countryId="us" />);

    const section = screen.getByRole("region", { name: "News and media" });
    expect(
      within(section).getByText("Featured news story"),
    ).toBeInTheDocument();
  });

  test("given the UK page then only UK categories appear", () => {
    render(<CitationsClient countryId="uk" />);

    expect(sectionHeadings()).toEqual(["Academic and research"]);
  });
});
