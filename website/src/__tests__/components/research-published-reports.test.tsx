import type { AnchorHTMLAttributes, ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import ResearchClient, {
  BlogPostCard,
} from "@/app/[countryId]/research/ResearchClient";
import {
  compareResearchItems,
  getLocationTags,
  getResearchItemKey,
  getResearchItems,
  getTopicTags,
  type ResearchItem,
} from "@/data/posts/postTransformers";
import { publishedReportItems } from "@/lib/publishedReports";
import {
  publishedReportCard,
  UK_REPORT_ID,
  US_REPORT_ID,
} from "../helpers/publishedReports";

const navigation = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => navigation.searchParams,
  useRouter: () => ({ replace: navigation.replace }),
  usePathname: () => "/us/research",
}));

// next/link draws an <a> too; this one says it was next/link's, so a test can
// tell it from a plain <a>, which the browser follows to another app.
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...linkProperties
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode }) => (
    <a href={href} data-next-link="" {...linkProperties}>
      {children}
    </a>
  ),
}));

/** The newest item on the research page. */
const NEWEST_DATE = getResearchItems()[0].date.slice(0, 10);

/** A report published after every post and tool, by the first author. */
const [NEWEST_REPORT] = publishedReportItems([
  publishedReportCard({
    title: "A published report on the child tax credit",
    report_data_last_modified: `${Number(NEWEST_DATE.slice(0, 4)) + 1}-01-01T00:00:00Z`,
  }),
]);

/** The page with `query` in its address. */
function renderResearchPage(
  publishedReports: ResearchItem[],
  query: Record<string, string> = {},
) {
  navigation.searchParams = new URLSearchParams(query);
  return render(
    <ResearchClient countryId="us" publishedReports={publishedReports} />,
  );
}

/** The titles of the cards shown, in their order. */
const shownTitles = () =>
  screen
    .getAllByRole("link")
    .map((card) => card.querySelector("p")?.textContent ?? "");

describe("ResearchClient with published reports", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([])),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("given a report among the posts then it has a card in the order of its date", () => {
    // Given
    const posts = getResearchItems();
    // A report dated late on the day of the fourth item.
    const [report] = publishedReportItems([
      publishedReportCard({
        report_data_last_modified: `${posts[3].date.slice(0, 10)}T23:59:59Z`,
      }),
    ]);
    const expected = [...posts, report]
      .filter((item) => item.tags.some((tag) => ["us", "global"].includes(tag)))
      .sort(compareResearchItems)
      .slice(0, 8)
      .map((item) => item.title);

    // When
    renderResearchPage([report]);

    // Then
    expect(expected).toContain(report.title);
    expect(shownTitles()).toEqual(expected);
  });

  test("given a report then the count of results includes it", () => {
    // Given
    const withoutReports = renderResearchPage([]);
    const countWithout = Number.parseInt(
      screen.getByText(/results?$/).textContent ?? "",
    );
    withoutReports.unmount();

    // When
    renderResearchPage([NEWEST_REPORT]);

    // Then
    expect(screen.getByText(`${countWithout + 1} results`)).toBeInTheDocument();
  });

  test.each<[string, Record<string, string>, boolean]>([
    ["articles", { types: "article" }, true],
    ["interactive tools", { types: "interactive" }, false],
    ["one of its topics", { topics: "tax" }, true],
    ["a topic it doesn't have", { topics: "health" }, false],
    ["its country", { locations: "us" }, true],
    ["another country", { locations: "uk" }, false],
    ["its author", { authors: "max-ghenis" }, true],
    ["another author", { authors: "nikhil-woodruff" }, false],
  ])(
    "given the page filtered to %s then the report's card shows: %s",
    (_label, query, shown) => {
      // When
      renderResearchPage([NEWEST_REPORT], query);

      // Then
      const card = screen.queryByText(NEWEST_REPORT.title);
      if (shown) {
        expect(card).toBeInTheDocument();
      } else {
        expect(card).not.toBeInTheDocument();
      }
    },
  );

  test("given a report about a place that no post has then the location filter offers that place", () => {
    // Given
    // A place no post will ever have, unlike a real state.
    const place = "us-zz";
    const [report] = publishedReportItems([
      publishedReportCard({ tags: [place, "tax"] }),
    ]);
    expect(getLocationTags()).not.toContain(place);

    // When
    renderResearchPage([report]);
    fireEvent.click(screen.getByRole("button", { name: "Show states" }));

    // Then
    expect(document.getElementById(`location-${place}`)).toBeInTheDocument();
  });

  test("given a report with a topic that no post has then the topic filter offers that topic", () => {
    // Given
    const topic = "a-topic-no-post-has";
    const [report] = publishedReportItems([
      publishedReportCard({ tags: [topic] }),
    ]);
    expect(getTopicTags()).not.toContain(topic);

    // When
    renderResearchPage([report]);

    // Then
    expect(document.getElementById(`topic-${topic}`)).toBeInTheDocument();
  });

  test("given its title in the search box then the report's card shows", async () => {
    // When
    renderResearchPage([NEWEST_REPORT], { search: NEWEST_REPORT.title });

    // Then
    await waitFor(() =>
      expect(screen.getByText(NEWEST_REPORT.title)).toBeInTheDocument(),
    );
  });
});

describe("BlogPostCard for a published report", () => {
  const [REPORT_WITH_PICTURE] = publishedReportItems([
    publishedReportCard({
      image: { media_type: "image/png", sha256: "a".repeat(64) },
    }),
  ]);

  test("given a report then its card opens the report's page in its own country with a plain link", () => {
    // When
    render(<BlogPostCard item={REPORT_WITH_PICTURE} countryId="uk" />);

    // Then
    const card = screen.getByRole("link");
    expect(card).toHaveAttribute(
      "href",
      "/us/research/expanding-the-child-tax-credit",
    );
    expect(card).not.toHaveAttribute("data-next-link");
  });

  test("given a report with a picture then the card shows it from its own address, not through Vercel's image optimization", () => {
    // When
    render(<BlogPostCard item={REPORT_WITH_PICTURE} countryId="us" />);

    // Then
    const picture = screen.getByRole("img", {
      name: REPORT_WITH_PICTURE.title,
    });
    expect(picture).toHaveAttribute(
      "src",
      `/api/policyengine/v2/published-reports/${US_REPORT_ID}/image?country_id=us`,
    );
    expect(picture).not.toHaveAttribute("width");
    expect(picture).not.toHaveAttribute("srcset");
  });

  test("given a report without a picture then the card's top is the grey area a post without one has", () => {
    // When
    render(<BlogPostCard item={NEWEST_REPORT} countryId="us" />);

    // Then
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});

describe("getResearchItemKey for published reports", () => {
  test("given US and UK reports at one address then their card keys differ from each other and from a post's", () => {
    // Given
    const [usReport, ukReport] = publishedReportItems([
      publishedReportCard(),
      publishedReportCard({ id: UK_REPORT_ID, country_id: "uk" }),
    ]);
    const post = getResearchItems().find((item) => !item.isApp)!;

    // When
    const keys = [usReport, ukReport, { ...post, slug: usReport.slug }].map(
      getResearchItemKey,
    );

    // Then
    expect(new Set(keys).size).toBe(3);
  });
});
