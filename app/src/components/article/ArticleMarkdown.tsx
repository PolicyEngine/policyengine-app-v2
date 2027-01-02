'use client';

/**
 * The text of an article: a research post, or a published report.
 *
 * Draws Markdown with the posts' headings, links, pictures, lists, tables,
 * quotes, code and footnotes. The website draws its posts with it (through its
 * `MarkdownFormatter`), so a change here changes every post.
 *
 * Both apps compile this folder, and `@/` means another folder in each, so its
 * files import one another, and everything else in `app/src`, by relative path.
 */
import React, { useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import type { Root as HtmlRoot } from 'hast';
import type { Definition, Nodes, Parents, Root } from 'mdast';
import ReactMarkdown, { type Components, type Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { remarkHeadingIds } from './articleHeadings';
import {
  blogColors,
  blogFontWeights,
  blogRadius,
  blogShadows,
  blogSpacing,
  blogTypography,
} from './articleStyles';
import { isSafeHref } from './safeHref';
import { useDisplayCategory } from './useDisplayCategory';

/** What the Markdown reader puts before a footnote's id. */
const DEFAULT_FOOTNOTE_ID_PREFIX = 'user-content-';

/** The component that draws a code block, for each language that has one. */
export type ArticleCodeBlocks = Record<string, ComponentType<{ data: string }>>;

export interface ArticleMarkdownProps {
  markdown: string;
  backgroundColor?: string;
  /** Read from the window's width when it isn't given. */
  displayCategory?: string;
  hideFootnotes?: boolean;
  /** Draws a block of these languages with its component, and without the code-block frame. */
  codeBlocks?: ArticleCodeBlocks;
  /**
   * None unless given, so HTML in the text shows as text. When any is given,
   * HTML on lines of its own is no longer read as a paragraph.
   */
  rehypePlugins?: Options['rehypePlugins'];
  /**
   * Letters, digits and hyphens that set this text's footnotes apart. Two
   * texts on one page need one each, or their footnotes share ids.
   */
  footnotePrefix?: string;
  /**
   * The numbers of this text's footnotes on its page, for a page that draws
   * its texts apart and numbers their footnotes together. With
   * `hideFootnotes`, `ArticleFootnotes` lists the notes.
   */
  footnoteNumbers?: FootnoteNumbers;
}

/**
 * The numbers of a text's footnotes on its page, by label as the Markdown
 * reader compares labels: its `identifier`.
 */
export type FootnoteNumbers = Readonly<Record<string, number>>;

/** A text whose footnotes have their numbers on its page. */
export interface NumberedText {
  markdown: string;
  footnoteNumbers: FootnoteNumbers;
}

/* ------------------------------------------------------------------ */
/*  Table components                                                   */
/* ------------------------------------------------------------------ */

/** The styles of a table's head, cells and rows. Rows count from 0, the head's included. */
export const articleTableStyles = {
  head: ({ mobile }: { mobile: boolean }): CSSProperties => ({
    padding: blogSpacing.padding.table.header,
    fontFamily: blogTypography.bodyFont,
    fontWeight: blogFontWeights.semiBold,
    fontSize: mobile ? blogTypography.smallMobile : blogTypography.smallDesktop,
    borderBottom: '1px solid black',
    backgroundColor: blogColors.primary,
    textAlign: 'center',
    verticalAlign: 'middle',
    color: 'white',
  }),
  cell: ({ mobile, firstColumn }: { mobile: boolean; firstColumn: boolean }): CSSProperties => ({
    padding: blogSpacing.padding.table.cell,
    fontFamily: blogTypography.bodyFont,
    fontSize: mobile ? blogTypography.smallMobile : blogTypography.smallDesktop,
    borderRight: firstColumn ? '1px solid black' : '',
    textAlign: firstColumn ? 'left' : 'center',
    verticalAlign: 'middle',
    boxShadow: blogShadows.tableCell,
  }),
  row: (rowIndex: number): CSSProperties => ({
    backgroundColor: rowIndex % 2 === 0 ? blogColors.backgroundPrimary : blogColors.backgroundTable,
  }),
};

function Td({ children }: { children?: React.ReactNode }) {
  const displayCategory = useDisplayCategory();
  const mobile = displayCategory === 'mobile';
  const ref = useRef<HTMLTableCellElement>(null);
  const [columnNumber, setColumnNumber] = useState<number | null>(null);

  useEffect(() => {
    setColumnNumber(ref.current?.cellIndex ?? null);
  }, []);

  return (
    <td ref={ref} style={articleTableStyles.cell({ mobile, firstColumn: columnNumber === 0 })}>
      {children}
    </td>
  );
}

function Tr({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLTableRowElement>(null);
  const [rowIndex, setRowIndex] = useState(0);

  useEffect(() => {
    setRowIndex(ref.current?.rowIndex ?? 0);
  }, []);

  return (
    <tr ref={ref} style={articleTableStyles.row(rowIndex)}>
      {children}
    </tr>
  );
}

/**
 * Horizontal scroll container for a markdown table, so a table wider than
 * the column scrolls on its own instead of widening the page. It carries the
 * table's vertical margins (so they still collapse with neighbouring
 * paragraphs) and its shadow (which a scroll container would otherwise clip).
 */
export function TableScroll({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    const update = () => setOverflowing(el.scrollWidth > el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) {
      observer.observe(el.firstElementChild);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-table-scroll=""
      // Only a table that scrolls needs a tab stop, so keyboard users can
      // reach its hidden columns.
      tabIndex={overflowing ? 0 : undefined}
      role={overflowing ? 'region' : undefined}
      aria-label={overflowing ? 'Scrollable table' : undefined}
      style={{
        overflowX: 'auto',
        maxWidth: '100%',
        marginTop: blogSpacing.marginTop.table,
        marginBottom: blogSpacing.marginBottom.table,
        boxShadow: blogShadows.table,
      }}
    >
      {children}
    </div>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  const displayCategory = useDisplayCategory();
  const mobile = displayCategory === 'mobile';

  return <th style={articleTableStyles.head({ mobile })}>{children}</th>;
}

/* ------------------------------------------------------------------ */
/*  Code blocks                                                        */
/* ------------------------------------------------------------------ */

/** Copies the code block's text, e.g. a citation, and says so for two seconds. */
function CopyCodeButton({ getText }: { getText: () => string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(getText());
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
      aria-label={copied ? 'Copied' : 'Copy to clipboard'}
      style={{
        fontSize: blogTypography.smallMobile,
        color: blogColors.textTertiary,
        padding: blogSpacing.padding.code,
        backgroundColor: blogColors.backgroundCodeLabel,
        border: 'none',
        borderLeft: `1px solid ${blogColors.borderDark}`,
        cursor: 'pointer',
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

/** A code block's frame with a copy button and, when given, its language label. */
export function CodeBlockFrame({
  language,
  children,
}: {
  language?: string;
  children: React.ReactNode;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  return (
    <div
      style={{
        margin: `${blogSpacing.marginBottom.code}px 0`,
        overflow: 'hidden',
        backgroundColor: blogColors.backgroundCode,
        border: `1px solid ${blogColors.borderMedium}`,
        boxShadow: blogShadows.codeBlock,
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          display: 'flex',
          borderBottom: `1px solid ${blogColors.borderDark}`,
        }}
      >
        {language && (
          <div
            style={{
              fontSize: blogTypography.smallMobile,
              color: blogColors.textTertiary,
              padding: blogSpacing.padding.code,
              backgroundColor: blogColors.backgroundCodeLabel,
              borderRadius: blogRadius.none,
              borderLeft: `1px solid ${blogColors.borderDark}`,
            }}
          >
            {language}
          </div>
        )}
        <CopyCodeButton getText={() => bodyRef.current?.innerText.trim() ?? ''} />
      </div>
      <div
        ref={bodyRef}
        style={{
          padding: blogSpacing.padding.codeBlock,
          whiteSpace: 'pre-wrap',
          overflowX: 'auto',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** The language of a code block, from the class Markdown gives it: `language-chart` is `chart`. */
function codeLanguage(className?: string): string | undefined {
  return className?.startsWith('language-') ? className.slice('language-'.length) : undefined;
}

/** Only the languages given count, not the names every object has, such as `constructor`. */
function codeBlockFor(codeBlocks?: ArticleCodeBlocks, language?: string) {
  return codeBlocks && language && Object.hasOwn(codeBlocks, language)
    ? codeBlocks[language]
    : undefined;
}

function inlineCodeStyle(fontSize: string): CSSProperties {
  return {
    fontFamily: blogTypography.monoFont,
    padding: blogSpacing.padding.code,
    borderRadius: blogRadius.none,
    backgroundColor: blogColors.backgroundCode,
    fontSize,
    boxShadow: blogShadows.tableCell,
    position: 'relative',
  };
}

/* ------------------------------------------------------------------ */
/*  Elements                                                           */
/* ------------------------------------------------------------------ */

function ArticleFrame({
  url,
  src,
  width,
  height,
}: {
  url: URL;
  src: string;
  width?: number | string;
  height?: number | string;
}) {
  const [requested, setRequested] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (requested) {
      frame.current?.focus();
    }
  }, [requested]);

  const host = url.hostname.replace(/\.$/, '');
  const belongsTo = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  const video = ['youtube.com', 'youtube-nocookie.com', 'youtu.be'].some(belongsTo);

  const waitsForClick = video || belongsTo('google.com');

  if (!requested && waitsForClick) {
    const id = video && url.pathname.match(/^\/embed\/([\w-]+)\/?$/)?.[1];
    return (
      <div
        style={{
          width: width ?? 300,
          height: height ?? 150,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: blogSpacing.xs,
          backgroundColor: blogColors.backgroundSecondary,
          fontFamily: blogTypography.bodyFont,
          fontSize: blogTypography.smallDesktop,
          color: blogColors.textSecondary,
        }}
      >
        <button
          type="button"
          onClick={() => setRequested(true)}
          style={{
            backgroundColor: blogColors.primary,
            color: blogColors.backgroundPrimary,
            padding: `${blogSpacing.xs}px ${blogSpacing.md}px`,
            borderRadius: blogRadius.sm,
            border: 'none',
            cursor: 'pointer',
            fontWeight: blogFontWeights.semiBold,
          }}
        >
          {video ? 'Play video' : 'Show content'}
        </button>
        <span>
          {video ? 'Playing loads the video from YouTube.' : 'This content loads from Google.'}
        </span>
        <a
          href={
            id && id !== 'videoseries' && id !== 'live_stream'
              ? `https://www.youtube.com/watch?v=${id}`
              : src
          }
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: blogColors.link, textDecoration: 'underline' }}
        >
          {video ? 'Watch on YouTube' : 'Open in a new tab'}
        </a>
      </div>
    );
  }

  return (
    <iframe
      // Some charts measure the page only as they load, so a new width loads
      // them again. An opened video stays as it is.
      key={waitsForClick ? undefined : width}
      ref={frame}
      title="embedded-content"
      src={src}
      scrolling="no"
      style={{ width, objectFit: 'contain', height, border: 'none' }}
    />
  );
}

const MobileFrameContext = React.createContext(false);

function MarkdownFrame({ src, width, height }: React.ComponentProps<'iframe'>) {
  const mobile = React.useContext(MobileFrameContext);
  if (!src?.trim()) {
    return null;
  }
  let url: URL;
  try {
    // Resolve relative chart paths for the host check only.
    url = new URL(src, 'https://policyengine.org/');
  } catch {
    return null;
  }
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        paddingBottom: blogSpacing.lg,
        width: '100%',
      }}
    >
      <ArticleFrame key={src} url={url} src={src} width={mobile ? '100%' : width} height={height} />
    </div>
  );
}

function articleComponents({
  mobile,
  backgroundColor,
  hideFootnotes,
  codeBlocks,
  footnoteIdPrefix,
}: {
  mobile: boolean;
  backgroundColor?: string;
  hideFootnotes: boolean;
  codeBlocks?: ArticleCodeBlocks;
  footnoteIdPrefix: string;
}): Components {
  return {
    blockquote: ({ children }) => (
      <blockquote
        style={{
          borderLeft: `4px solid ${blogColors.primary}`,
          paddingLeft: blogSpacing.md,
          margin: `${blogSpacing.lg}px 0`,
          fontStyle: 'italic',
          color: blogColors.textSecondary,
          backgroundColor: blogColors.backgroundSecondary,
          padding: `${blogSpacing.sm}px ${blogSpacing.md}px`,
          borderRadius: blogRadius.blockquote,
        }}
      >
        {children}
      </blockquote>
    ),

    p: ({ children }) => (
      <p
        style={{
          fontFamily: blogTypography.bodyFont,
          fontSize: mobile ? blogTypography.bodyMobile : blogTypography.bodyDesktop,
          backgroundColor,
          lineHeight: blogTypography.bodyLineHeight,
          marginTop: blogSpacing.marginTop.paragraph,
          marginBottom: blogSpacing.marginBottom.paragraph,
          color: blogColors.textPrimary,
        }}
      >
        {children}
      </p>
    ),

    img: ({ src, alt }) => {
      if (!src || typeof src !== 'string') {
        return null;
      }
      const transformedSrc = src.startsWith('/images/') ? src.replace('/images/', '/assets/') : src;

      return (
        <span
          style={{
            display: 'block',
            padding: 0,
            marginTop: blogSpacing.marginTop.image,
            marginBottom: blogSpacing.marginBottom.image,
          }}
        >
          <img
            src={transformedSrc}
            alt={alt || ''}
            style={{
              width: '100%',
              height: 'auto',
              maxWidth: '100%',
              objectFit: 'contain',
              borderRadius: blogRadius.md,
              boxShadow: blogShadows.image,
              display: 'block',
            }}
          />
          {alt && (
            <span
              style={{
                display: 'block',
                fontFamily: blogTypography.bodyFont,
                color: blogColors.anchorLink,
                fontStyle: 'italic',
                fontSize: mobile ? blogTypography.smallMobile : blogTypography.smallDesktop,
                marginTop: blogSpacing.sm,
                textAlign: 'center',
              }}
            >
              {alt}
            </span>
          )}
        </span>
      );
    },

    ul: ({ children }) => (
      <ul
        style={{
          // Tailwind's preflight removes list markers; restore them.
          listStyleType: 'disc',
          paddingLeft: blogSpacing.lg,
          marginBottom: blogSpacing.marginBottom.list,
          marginTop: blogSpacing.marginTop.list,
          fontFamily: blogTypography.bodyFont,
          fontSize: mobile ? blogTypography.bodyMobile : blogTypography.bodyDesktop,
          lineHeight: blogTypography.bodyLineHeight,
          color: blogColors.textPrimary,
        }}
      >
        {children}
      </ul>
    ),

    ol: ({ children }) => (
      <ol
        style={{
          // Tailwind's preflight removes list markers; restore them.
          listStyleType: 'decimal',
          paddingLeft: blogSpacing.lg,
          marginBottom: blogSpacing.marginBottom.list,
          marginTop: blogSpacing.marginTop.list,
          fontFamily: blogTypography.bodyFont,
          fontSize: mobile ? blogTypography.bodyMobile : blogTypography.bodyDesktop,
          lineHeight: blogTypography.bodyLineHeight,
          color: blogColors.textPrimary,
        }}
      >
        {children}
      </ol>
    ),

    li: ({ children }) => (
      <li
        style={{
          marginLeft: blogSpacing.xs + 2,
          marginBottom: blogSpacing.xs,
          lineHeight: 1.5,
        }}
      >
        {children}
      </li>
    ),

    iframe: MarkdownFrame,

    strong: ({ children }) => (
      <span
        style={{
          fontWeight: blogFontWeights.semiBold,
          color: blogColors.textHeading,
        }}
      >
        {children}
      </span>
    ),

    a: ({ href, children, className, id: ownId }) => {
      let id: string | undefined;
      let footnoteNumber: number | null = null;
      let isFootnoteRef = false;

      if (href?.startsWith(`#${footnoteIdPrefix}fn-`)) {
        id = href.replace(`#${footnoteIdPrefix}fn-`, `${footnoteIdPrefix}fnref-`);
        footnoteNumber = parseInt(id?.split('-').pop() || '0', 10);
        isFootnoteRef = true;
        // A footnote called more than once: each later call has an id of its own
        // (fnref-1-2, ...), which the note's matching return link points to.
        id = ownId ?? id;
      } else if (href?.startsWith(`#${footnoteIdPrefix}fnref-`)) {
        id = href.replace(`#${footnoteIdPrefix}fnref-`, `${footnoteIdPrefix}fn-`);
      }

      // Never pass untrusted schemes (javascript:, data:, vbscript:, …) to
      // the anchor href. If the href is unsafe, fall through to rendering
      // the link text as a plain span so the content is still visible.
      const safeHref = href && isSafeHref(href) ? href : undefined;

      if (className === 'cta-button') {
        if (!safeHref) {
          return (
            <span
              style={{
                display: 'inline-block',
                color: blogColors.textSecondary,
                fontWeight: blogFontWeights.semiBold,
                fontFamily: blogTypography.bodyFont,
              }}
            >
              {children}
            </span>
          );
        }
        return (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-block',
              backgroundColor: blogColors.primary,
              color: 'white',
              padding: '12px 24px',
              borderRadius: blogRadius.md,
              textDecoration: 'none',
              fontWeight: blogFontWeights.semiBold,
              fontFamily: blogTypography.bodyFont,
              transition: 'background-color 0.2s ease',
              border: 'none',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = blogColors.primaryHover;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = blogColors.primary;
            }}
          >
            {children}
          </a>
        );
      }

      if (!safeHref) {
        return <span style={{ color: blogColors.textSecondary }}>{children}</span>;
      }

      return (
        <a
          id={id}
          href={safeHref}
          target={safeHref.startsWith('#') ? '' : '_blank'}
          rel="noopener noreferrer"
          style={{
            color: blogColors.link,
            textDecoration: 'none',
            borderBottom: `1px solid ${blogColors.link}`,
            fontWeight: safeHref.startsWith('#') ? 'normal' : blogFontWeights.medium,
            transition: 'background-color 0.2s ease, color 0.2s ease',
            borderRadius: blogRadius.sm,
            scrollMarginTop: isFootnoteRef ? '80px' : undefined,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = blogColors.link;
            e.currentTarget.style.color = 'white';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.color = blogColors.link;
          }}
        >
          {footnoteNumber || children}
        </a>
      );
    },

    h1: ({ children, id: slug }) => {
      return (
        <div style={{ position: 'relative' }}>
          <h1
            id={slug}
            style={{
              marginBottom: blogSpacing.xl,
              marginTop: blogSpacing.marginTop.heading1,
              fontWeight: blogFontWeights.bold,
              color: blogColors.textHeading,
              borderBottom: `1px solid ${blogColors.borderLight}`,
              paddingBottom: blogSpacing.xs,
              fontSize: mobile ? blogTypography.h1Mobile : blogTypography.h1Desktop,
              scrollMarginTop: '70px',
            }}
          >
            {children}
            <a
              href={`#${slug}`}
              aria-label="Direct link to heading"
              style={{
                position: 'absolute',
                marginLeft: '10px',
                opacity: 0,
                fontSize: '0.6em',
                transition: 'opacity 0.2s',
                color: blogColors.anchorLink,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '0')}
            >
              #
            </a>
          </h1>
        </div>
      );
    },

    h2: ({ children, id: slug }) => {
      return (
        <div style={{ position: 'relative' }}>
          <h2
            id={slug}
            style={{
              marginBottom: blogSpacing.lg,
              marginTop: blogSpacing.marginTop.heading2,
              fontWeight: blogFontWeights.semiBold,
              color: blogColors.textHeading2,
              fontSize: mobile ? blogTypography.h2Mobile : blogTypography.h2Desktop,
              borderBottom: `1px solid ${blogColors.borderLight}`,
              paddingBottom: 6,
              scrollMarginTop: '70px',
            }}
          >
            {children}
            <a
              href={`#${slug}`}
              aria-label="Direct link to heading"
              style={{
                position: 'absolute',
                marginLeft: blogSpacing.xs,
                opacity: 0,
                fontSize: '0.8em',
                transition: 'opacity 0.2s',
                color: blogColors.anchorLink,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '0')}
            >
              #
            </a>
          </h2>
        </div>
      );
    },

    h3: ({ children, id: slug }) => {
      return (
        <div style={{ position: 'relative' }}>
          <h3
            id={slug}
            style={{
              marginBottom: blogSpacing.md,
              marginTop: blogSpacing.marginTop.heading3,
              fontWeight: blogFontWeights.semiBold,
              color: blogColors.textHeading3,
              fontSize: mobile ? blogTypography.h3Mobile : blogTypography.h3Desktop,
              scrollMarginTop: '70px',
            }}
          >
            {children}
            <a
              href={`#${slug}`}
              aria-label="Direct link to heading"
              style={{
                position: 'absolute',
                marginLeft: '6px',
                opacity: 0,
                fontSize: '0.7em',
                transition: 'opacity 0.2s',
                color: blogColors.anchorLink,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '0')}
            >
              #
            </a>
          </h3>
        </div>
      );
    },

    h4: ({ children, id: slug }) => {
      return (
        <div style={{ position: 'relative' }}>
          <h4
            id={slug}
            style={{
              marginBottom: 14,
              marginTop: blogSpacing.marginTop.heading4,
              fontWeight: blogFontWeights.semiBold,
              color: blogColors.textHeading4,
              fontSize: mobile ? blogTypography.h4Mobile : blogTypography.h4Desktop,
              scrollMarginTop: '70px',
            }}
          >
            {children}
            <a
              href={`#${slug}`}
              aria-label="Direct link to heading"
              style={{
                position: 'absolute',
                marginLeft: '5px',
                opacity: 0,
                fontSize: '0.7em',
                transition: 'opacity 0.2s',
                color: blogColors.anchorLink,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '0')}
            >
              #
            </a>
          </h4>
        </div>
      );
    },

    section: ({ children, className }) => {
      const filteredChildren = React.Children.toArray(children).filter((child) => {
        const el = child as React.ReactElement<{ id?: string }>;
        return el?.props?.id !== 'footnote-label';
      });

      if (className === 'footnotes') {
        if (hideFootnotes) {
          return null;
        }
        return (
          <div
            style={{
              borderTop: `1px solid ${blogColors.borderDark}`,
              paddingTop: blogSpacing.xl,
              marginTop: blogSpacing.xxl,
              marginBottom: blogSpacing.lg,
              backgroundColor: blogColors.backgroundSecondary,
              borderRadius: blogRadius.md,
              padding: `${blogSpacing.lg}px ${blogSpacing.md}px`,
              fontSize: mobile ? blogTypography.smallMobile : blogTypography.smallDesktop,
              color: blogColors.textSecondary,
            }}
          >
            {filteredChildren}
          </div>
        );
      }
      return <section>{children}</section>;
    },

    table: ({ children }) => (
      <TableScroll>
        <table
          style={{
            display: 'table',
            width: '100%',
            borderCollapse: 'separate',
            borderSpacing: 0,
            overflow: 'hidden',
          }}
        >
          {children}
        </table>
      </TableScroll>
    ),

    th: Th,

    td: Td,
    tr: Tr,

    code: ({ children, className }) => {
      const childText = String(children);

      const CodeBlock = codeBlockFor(codeBlocks, codeLanguage(className));
      if (CodeBlock) {
        return <CodeBlock data={childText} />;
      }

      return (
        <code
          style={inlineCodeStyle(mobile ? blogTypography.smallMobile : blogTypography.smallDesktop)}
        >
          {children}
        </code>
      );
    },

    pre: ({ children }) => {
      const codeChild = React.Children.toArray(children).find((child) => {
        const el = child as React.ReactElement<{ className?: string }>;
        return el?.props?.className?.includes('language-');
      });
      const language = (
        codeChild as React.ReactElement<{ className?: string }>
      )?.props?.className?.replace('language-', '');

      // A block with its own component is drawn without the code-block frame.
      if (codeBlockFor(codeBlocks, language)) {
        return <>{children}</>;
      }

      return <CodeBlockFrame language={language}>{children}</CodeBlockFrame>;
    },
  };
}

/* ------------------------------------------------------------------ */
/*  The whole text                                                     */
/* ------------------------------------------------------------------ */

/**
 * HTML on lines of its own. Left as typed, its tags show as text and the lines
 * between them are read as Markdown, so a single line becomes a paragraph and
 * a line such as "- item" a list. HTML inside a sentence stays HTML, which
 * shows as text without a plugin to read it: read as text, `remark-gfm` would
 * turn an address in it into a link.
 */
const HTML_BLOCKS = ['htmlFlow'];

/** Leaves the given parts of Markdown's syntax as the characters the author typed. */
function remarkLeaveAsTyped(this: { data: () => object }, constructs: string[]) {
  const parserSettings = this.data() as { micromarkExtensions?: object[] };
  parserSettings.micromarkExtensions = [
    ...(parserSettings.micromarkExtensions ?? []),
    { disable: { null: constructs } },
  ];
}

/** How `ArticleMarkdown` reads Markdown when no rehype plugin is given. */
export const ARTICLE_REMARK_PLUGINS: NonNullable<Options['remarkPlugins']> = [
  remarkGfm,
  [remarkLeaveAsTyped, HTML_BLOCKS],
];

/**
 * Renames footnotes to their numbers on the page. The reader draws no call
 * without a number, so none is listed; a note without one keeps its place
 * under a label that no number takes, as it may hold a note that has one.
 */
function numberFootnotes(parent: Parents, numbers: ReadonlyMap<string, number>): void {
  for (const child of parent.children as Nodes[]) {
    if (child.type === 'footnoteReference' || child.type === 'footnoteDefinition') {
      const pageNumber = numbers.get(child.identifier);
      const pageLabel =
        pageNumber === undefined ? `unnumbered-${child.identifier}` : String(pageNumber);
      child.identifier = pageLabel;
      child.label = pageLabel;
    }
    if ('children' in child) {
      numberFootnotes(child, numbers);
    }
  }
}

function remarkNumberFootnotes(footnoteNumbers: FootnoteNumbers) {
  const numbers = new Map(Object.entries(footnoteNumbers));
  return (tree: Root) => numberFootnotes(tree, numbers);
}

/** A text's link definitions, by label, as the reader picks them: the first typed. */
function linkDefinitions(node: Nodes, found = new Map<string, Definition>()) {
  if (node.type === 'definition' && !found.has(node.identifier.toUpperCase())) {
    found.set(node.identifier.toUpperCase(), node);
  }
  if ('children' in node) {
    for (const child of node.children) {
      linkDefinitions(child, found);
    }
  }
  return found;
}

/**
 * Gives each link and picture that names its address by a label
 * (`[text][label]`) the address that its own text defines, so that it no
 * longer needs the definition.
 */
function fillInAddresses(parent: Parents, definitions: ReadonlyMap<string, Definition>): void {
  const children = parent.children as Nodes[];
  children.forEach((child, index) => {
    if (child.type === 'linkReference' || child.type === 'imageReference') {
      const definition = definitions.get(child.identifier.toUpperCase());
      if (definition) {
        const { url, title } = definition;
        children[index] =
          child.type === 'linkReference'
            ? { type: 'link', url, title, children: child.children }
            : { type: 'image', url, title, alt: child.alt };
      }
    }
    const filledIn = children[index];
    if ('children' in filledIn) {
      fillInAddresses(filledIn, definitions);
    }
  });
}

/**
 * Reads the texts given in place of the empty text, one after another, each
 * with its footnotes numbered and its links' addresses filled in: the reader
 * then lists all their notes together, and no text's labels meet another's.
 */
function remarkReadTexts(
  this: { parse: (markdown: string) => unknown },
  texts: readonly NumberedText[]
) {
  const parse = (markdown: string) => this.parse(markdown) as Root;
  return (): Root => ({
    type: 'root',
    children: texts.flatMap(({ markdown, footnoteNumbers }) => {
      const tree = parse(markdown);
      fillInAddresses(tree, linkDefinitions(tree));
      numberFootnotes(tree, new Map(Object.entries(footnoteNumbers)));
      return tree.children;
    }),
  });
}

/** Keeps only the footnotes, which the Markdown reader puts at the end of a text. */
function rehypeKeepOnlyFootnotes() {
  return (tree: HtmlRoot) => {
    tree.children = tree.children.filter(
      (node) =>
        node.type === 'element' &&
        node.tagName === 'section' &&
        Boolean(node.properties.dataFootnotes)
    );
  };
}

export function ArticleMarkdown({
  markdown,
  backgroundColor,
  displayCategory: propDisplayCategory,
  hideFootnotes = false,
  codeBlocks,
  rehypePlugins,
  footnotePrefix,
  footnoteNumbers,
}: ArticleMarkdownProps) {
  const hookDisplayCategory = useDisplayCategory();
  const displayCategory = propDisplayCategory || hookDisplayCategory;
  const mobile = displayCategory === 'mobile';
  const footnoteIdPrefix = footnotePrefix
    ? `${DEFAULT_FOOTNOTE_ID_PREFIX}${footnotePrefix}-`
    : DEFAULT_FOOTNOTE_ID_PREFIX;

  if (!markdown) {
    return null;
  }

  const components = articleComponents({
    mobile,
    backgroundColor,
    hideFootnotes,
    codeBlocks,
    footnoteIdPrefix,
  });

  const readingPlugins = [
    ...(rehypePlugins?.length ? [remarkGfm] : ARTICLE_REMARK_PLUGINS),
    remarkHeadingIds,
  ];

  const content = (
    <ReactMarkdown
      remarkPlugins={
        footnoteNumbers
          ? [...readingPlugins, [remarkNumberFootnotes, footnoteNumbers]]
          : readingPlugins
      }
      rehypePlugins={rehypePlugins}
      remarkRehypeOptions={{ clobberPrefix: footnoteIdPrefix }}
      components={components}
    >
      {markdown}
    </ReactMarkdown>
  );
  return <MobileFrameContext.Provider value={mobile}>{content}</MobileFrameContext.Provider>;
}

export interface ArticleFootnotesProps {
  /** A page's texts, each drawn by `ArticleMarkdown` with `hideFootnotes` and its numbers. */
  texts: readonly NumberedText[];
  backgroundColor?: string;
  displayCategory?: ArticleMarkdownProps['displayCategory'];
}

/**
 * The footnotes of a page's texts, as one list, as a research post lists its
 * own. It reads texts as `ArticleMarkdown` does when given no rehype plugins.
 */
export function ArticleFootnotes({
  texts,
  backgroundColor,
  displayCategory: propDisplayCategory,
}: ArticleFootnotesProps) {
  const hookDisplayCategory = useDisplayCategory();
  const displayCategory = propDisplayCategory || hookDisplayCategory;

  if (!texts.some((text) => Object.keys(text.footnoteNumbers).length > 0)) {
    return null;
  }

  const components = articleComponents({
    mobile: displayCategory === 'mobile',
    backgroundColor,
    hideFootnotes: false,
    footnoteIdPrefix: DEFAULT_FOOTNOTE_ID_PREFIX,
  });

  return (
    <ReactMarkdown
      remarkPlugins={[...ARTICLE_REMARK_PLUGINS, [remarkReadTexts, texts]]}
      rehypePlugins={[rehypeKeepOnlyFootnotes]}
      remarkRehypeOptions={{ clobberPrefix: DEFAULT_FOOTNOTE_ID_PREFIX }}
      components={components}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  One line of text                                                   */
/* ------------------------------------------------------------------ */

/** What Markdown reads as a block. One line of text has none of these. */
const BLOCKS = [
  'blockQuote',
  'codeFenced',
  'codeIndented',
  'definition',
  'headingAtx',
  ...HTML_BLOCKS,
  'list',
  'setextUnderline',
  'thematicBreak',
];

/**
 * One line of text, such as a figure's caption, with only links, emphasis and
 * code. Anything else Markdown would read, such as a heading's "#" or a
 * picture, stays as typed. It adds no element around the text.
 */
export function ArticleInlineMarkdown({ markdown }: { markdown: string }) {
  // The parser drops a leading byte-order mark and counts positions without it,
  // and a second one would be read the same way after the first was removed.
  const parsedText = markdown.replace(/^\uFEFF+/, '');
  const { a, strong } = articleComponents({
    mobile: false,
    hideFootnotes: false,
    footnoteIdPrefix: DEFAULT_FOOTNOTE_ID_PREFIX,
  });

  return (
    <ReactMarkdown
      remarkPlugins={[[remarkLeaveAsTyped, BLOCKS]]}
      components={{
        a,
        strong,
        code: ({ children }) => <code style={inlineCodeStyle('inherit')}>{children}</code>,
        p: ({ children }) => <>{children}</>,
        img: ({ node }) => (
          <>{parsedText.slice(node?.position?.start.offset, node?.position?.end.offset)}</>
        ),
      }}
    >
      {parsedText}
    </ReactMarkdown>
  );
}
