import { cleanup, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, test, vi } from "vitest";

import ArticleClient from "@/app/[countryId]/research/[slug]/ArticleClient";
import { getPostsSorted } from "@/data/posts/postTransformers";
import { getArticleContent } from "@/lib/articles";
import { FUNDING_CREDITS } from "@/lib/fundingCredit";
import { formatArticle } from "@/lib/llmsTxt";
import type { BlogPost } from "@/types/blog";

// Nuffield Foundation, Guide for grant-holders (July 2025), section 3.4: the
// full acknowledgement, as a reader sees it.
const NUFFIELD_TEXT =
  "The Nuffield Foundation is an independent charitable trust with a mission to advance social well-being. It funds and undertakes rigorous research, encourages innovation and supports the use of sound evidence to inform social and economic policy, and improve people’s lives. The Nuffield Foundation is the founder and co-funder of the Nuffield Council on Bioethics, the Ada Lovelace Institute and the Nuffield Family Justice Observatory. This project has been funded by the Nuffield Foundation, but the views expressed are those of the authors and not necessarily the Foundation. Find out more at: nuffieldfoundation.org. Bluesky: @nuffieldfoundation.org LinkedIn: Nuffield Foundation";

const posts = getPostsSorted();
const credited = posts.filter((post) => post.funder);

function showArticle(post: BlogPost) {
  render(
    <ArticleClient
      post={post}
      content="Post body."
      isNotebook={false}
      countryId="uk"
    />,
  );
}

describe("article funding credit", () => {
  beforeAll(() => {
    // jsdom has no matchMedia; the article's display-category hook reads it.
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  test("given each post with a funder then the page shows the funder's exact words once", () => {
    expect(credited.length).toBeGreaterThan(0);
    for (const post of credited) {
      expect(Object.keys(FUNDING_CREDITS), post.slug).toContain(post.funder);
      showArticle(post);
      const credit = screen.getByRole("region", { name: "Funding" });
      expect(credit.textContent!.replace(/\s+/g, " ").trim(), post.slug).toBe(
        NUFFIELD_TEXT,
      );
      cleanup();
    }
  });

  test("given a post with no funder then the page shows no credit", () => {
    const post = posts.find((p) => !p.funder)!;
    showArticle(post);
    expect(screen.getByText("Post body.")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Funding" }),
    ).not.toBeInTheDocument();
  });

  test("given a post with a funder then its own text doesn't credit the funder again", () => {
    const repeats = credited
      .filter((post) =>
        /funded by (the )?\[?Nuffield/i.test(getArticleContent(post.filename)),
      )
      .map((post) => post.slug);
    expect(repeats).toEqual([]);
  });

  test("given the llms.txt files then an article carries the credit exactly when its post has a funder", () => {
    const post = credited[0];
    const withCredit = formatArticle(post, "Post body.", {});
    const without = formatArticle(
      { ...post, funder: undefined },
      "Post body.",
      {},
    );
    expect(withCredit).toBe(`${without}\n${FUNDING_CREDITS.nuffield}\n`);
    expect(without).not.toContain("Nuffield");
  });
});
