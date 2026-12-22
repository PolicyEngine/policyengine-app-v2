import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { MarkdownFormatter } from "@/components/blog/MarkdownFormatter";

vi.mock("@/components/blog/LazyPlot", () => ({
  LazyPlot: () => <div>Plotly chart</div>,
}));

const PLOTLY_BLOCK = '```plotly\n{"data": [], "layout": {}}\n```';
const HIGHLIGHTED_BLOCK =
  "```highlighted-block\nCosts rise.\n&&&\nPoverty falls.\n```";

describe("MarkdownFormatter code blocks", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  test.each([
    ["plotly", PLOTLY_BLOCK, "Plotly chart"],
    ["highlighted-block", HIGHLIGHTED_BLOCK, "Costs rise."],
  ])(
    "given a %s block then it is drawn in a code block's frame without its language",
    (language, markdown, drawnText) => {
      render(<MarkdownFormatter markdown={markdown} />);

      expect(screen.getByText(drawnText)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Copy to clipboard" }),
      ).toBeInTheDocument();
      expect(screen.queryByText(language)).not.toBeInTheDocument();
    },
  );
});
