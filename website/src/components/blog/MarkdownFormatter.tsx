"use client";

/**
 * MarkdownFormatter component.
 *
 * Renders markdown content with custom styling for blog posts. The styling is
 * app/src/components/article/ArticleMarkdown.tsx, which app v3 shares. This
 * file adds what only posts have: chart, household, Plotly and highlighted
 * code blocks, raw HTML, and the footnotes of a notebook.
 */

import React, { useEffect, useRef, useState } from "react";
import rehypeRaw from "rehype-raw";
import {
  type ArticleCodeBlocks,
  ArticleMarkdown,
  CodeBlockFrame,
} from "../../../../app/src/components/article/ArticleMarkdown";
import {
  blogColors,
  blogRadius,
  blogShadows,
  blogSpacing,
} from "../../../../app/src/components/article/articleStyles";
import { isSafeHref } from "../../../../app/src/components/article/safeHref";
import { useDisplayCategory } from "../../../../app/src/components/article/useDisplayCategory";
import { LazyBlogChart } from "./LazyBlogChart";
import { LazyBlogHousehold } from "./LazyBlogHousehold";
import { LazyPlot } from "./LazyPlot";

function safeJsonParse(
  data: string | string[],
): Record<string, unknown> | null {
  try {
    const jsonString = Array.isArray(data) ? data[0] : data;
    return JSON.parse(jsonString);
  } catch (err) {
    console.error("[PLOTLY] Failed to parse JSON:", err);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Highlighted block (side-by-side content)                           */
/* ------------------------------------------------------------------ */

export function HighlightedBlock({
  data,
  leftContent,
  rightContent,
}: {
  data?: string[];
  leftContent?: React.ReactNode;
  rightContent?: React.ReactNode;
}) {
  let left = leftContent;
  let right = rightContent;

  if (!left && !right && data) {
    const content = data[0];
    const parts = content.split("&&&");
    if (parts.length !== 2) {
      // Malformed highlighted-block: fall back to rendering the single pane
      // so we still show the content instead of silently breaking the layout.
      console.warn(
        `[HighlightedBlock] Expected 2 parts separated by "&&&" but got ${parts.length}; ` +
          "rendering as a single column.",
      );
      left = <MarkdownFormatter markdown={content} />;
      right = null;
    } else {
      left = <MarkdownFormatter markdown={parts[0]} />;
      right = (
        <MarkdownFormatter
          markdown={parts[1]}
          backgroundColor={blogColors.backgroundSecondary}
        />
      );
    }
  }

  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    setHeight(ref.current?.clientHeight ?? 0);
  }, []);

  return (
    <>
      <div
        ref={ref}
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          width: "100%",
          backgroundColor: blogColors.backgroundSecondary,
          zIndex: 999,
          alignItems: "start",
          justifyContent: "center",
          paddingLeft: "10vw",
          paddingRight: "10vw",
          boxShadow: blogShadows.highlightedBlock,
          paddingBottom: 0,
          paddingTop: blogSpacing.xxl + 18,
        }}
      >
        <div
          style={{
            width: "50vw",
            display: "flex",
            flexDirection: "column",
            backgroundColor: blogColors.backgroundSecondary,
            position: "sticky",
            top: 150,
            paddingBottom: blogSpacing.lg,
          }}
        >
          {left}
        </div>
        <div
          style={{
            width: "30vw",
            backgroundColor: blogColors.backgroundSecondary,
          }}
        >
          {right}
        </div>
      </div>
      <div
        style={{
          height,
          marginBottom: blogSpacing.xxl + 18,
          marginTop: blogSpacing.xxl + 18,
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Plotly chart code block                                            */
/* ------------------------------------------------------------------ */

export function PlotlyChartCode({
  data,
  backgroundColor,
}: {
  data: string | string[];
  backgroundColor?: string;
}) {
  const displayCategory = useDisplayCategory();
  const mobile = displayCategory === "mobile";
  const plotlyData = safeJsonParse(data);

  if (!plotlyData) return null;

  const layout = plotlyData.layout as Record<string, unknown> | undefined;
  const defaultMargins = { l: 20, r: 20, t: 20, b: 20 };
  const margins = {
    ...defaultMargins,
    ...((layout?.margin as Record<string, number>) || {}),
  };

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        justifyContent: "center",
        marginBottom: 20,
      }}
    >
      <LazyPlot
        data={(plotlyData.data as Plotly.Data[]) || []}
        layout={{
          ...(layout as Partial<Plotly.Layout>),
          width: mobile ? 400 : undefined,
          height: 600,
          plot_bgcolor: backgroundColor || "transparent",
          paper_bgcolor: backgroundColor || "transparent",
          margin: margins,
          autosize: true,
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: "100%", maxWidth: "100%" }}
        useResizeHandler
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main MarkdownFormatter                                             */
/* ------------------------------------------------------------------ */

/**
 * The posts' own code blocks. Charts and households draw their own figure;
 * the other two keep the frame of a code block, without its language label.
 */
const POST_CODE_BLOCKS: ArticleCodeBlocks = {
  chart: ({ data }) => <LazyBlogChart data={data} />,
  household: ({ data }) => <LazyBlogHousehold data={data} />,
  plotly: ({ data }) => (
    <CodeBlockFrame>
      <PlotlyChartCode data={data} />
    </CodeBlockFrame>
  ),
  "highlighted-block": ({ data }) => (
    <CodeBlockFrame>
      <HighlightedBlock data={[data]} />
    </CodeBlockFrame>
  ),
};

export function MarkdownFormatter({
  markdown,
  backgroundColor,
  displayCategory,
  hideFootnotes = false,
}: {
  markdown: string;
  backgroundColor?: string;
  displayCategory?: string;
  hideFootnotes?: boolean;
}) {
  return (
    <ArticleMarkdown
      markdown={markdown}
      backgroundColor={backgroundColor}
      displayCategory={displayCategory}
      hideFootnotes={hideFootnotes}
      codeBlocks={POST_CODE_BLOCKS}
      rehypePlugins={[rehypeRaw]}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  Inline link parser (for footnotes section)                         */
/* ------------------------------------------------------------------ */

function parseInlineLinks(text: string): React.ReactNode[] {
  const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match;

  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    parts.push(
      isSafeHref(match[2]) ? (
        <a
          key={match.index}
          href={match[2]}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: blogColors.link,
            textDecoration: "none",
            borderBottom: `1px solid ${blogColors.link}`,
          }}
        >
          {match[1]}
        </a>
      ) : (
        <span key={match.index}>{match[1]}</span>
      ),
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : [text];
}

/* ------------------------------------------------------------------ */
/*  FootnotesSection (consolidated footnotes for notebooks)            */
/* ------------------------------------------------------------------ */

export function FootnotesSection({
  footnotes,
  displayCategory: propDisplayCategory,
}: {
  footnotes: Record<string, string>;
  displayCategory?: string;
}) {
  const hookDisplayCategory = useDisplayCategory();
  const displayCategory = propDisplayCategory || hookDisplayCategory;
  const mobile = displayCategory === "mobile";

  const sortedKeys = Object.keys(footnotes).sort(
    (a, b) => parseInt(a, 10) - parseInt(b, 10),
  );

  if (sortedKeys.length === 0) return null;

  return (
    <div
      style={{
        borderTop: `1px solid ${blogColors.borderDark}`,
        paddingTop: blogSpacing.md,
        marginTop: blogSpacing.xxl,
        marginBottom: blogSpacing.lg,
        backgroundColor: blogColors.backgroundSecondary,
        borderRadius: blogRadius.md,
        padding: `${blogSpacing.md}px ${blogSpacing.md}px`,
        fontSize: mobile ? "0.8rem" : "0.85rem",
        color: blogColors.textSecondary,
      }}
    >
      <ol style={{ margin: 0, paddingLeft: blogSpacing.lg }}>
        {sortedKeys.map((key) => (
          <li
            key={key}
            id={`user-content-fn-${key}`}
            style={{
              marginBottom: blogSpacing.xs,
              lineHeight: 1.4,
              scrollMarginTop: "80px",
            }}
          >
            {parseInlineLinks(footnotes[key])}{" "}
            <a
              href={`#user-content-fnref-${key}`}
              style={{
                color: blogColors.link,
                textDecoration: "none",
                fontSize: "0.85em",
              }}
              aria-label="Back to reference"
            >
              ↩
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
