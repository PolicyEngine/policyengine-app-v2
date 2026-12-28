'use client';

import { useMemo, type ComponentType, type CSSProperties, type Key, type ReactNode } from 'react';
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { components } from '@/api/publicApi/schema';
import {
  ArticleLayout,
  type ArticleAuthor,
  type ArticleLinkProps,
  type ArticleTagLink,
} from '@/components/article/ArticleLayout';
import { ArticleFootnotes, ArticleMarkdown } from '@/components/article/ArticleMarkdown';
import { readingTimeForWords } from '@/components/article/readingTime';
import { CALCULATOR_URL } from '@/constants';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { ReportRerunContext, type ReportRerun } from '@/contexts/ReportRerunContext';
import { V2BudgetWindowContext, V2BudgetWindowRunContext } from '@/contexts/V2BudgetWindowContext';
import { getTopicLabel, locationLabels, topicLabels } from '@/data/posts/tagLabels';
import { colors, spacing, typography } from '@/designTokens';
import { useV2ReportAtRun, v2ReportQueryKeys } from '@/hooks/useV2Reports';
import { drawsCard, type CardHousehold, type OutputCardKey } from '@/libs/flagship/outputCards';
import { householdsOnPage } from '@/libs/flagship/publicationContent';
import { publishedReportPath, WEBSITE_ORIGIN } from '@/libs/flagship/publishedReportAddress';
import { publishedReportImagePath } from '@/libs/flagship/publishedReportImage';
import { localeCode } from '@/utils/formatters';
import { pageFootnoteNumbers } from './pageFootnotes';
import type { PublishedReportCardProperties } from './PublishedReportCard';

type Schemas = components['schemas'];

/**
 * What the page shows of a published report, as `GET /v2/published-reports/{id}`
 * answers it. The author's preview leaves its picture out, and passes the
 * picture's address instead (`imageAddress`).
 */
export type PublishedReportShown = Partial<Pick<Schemas['PublishedReportItem'], 'image'>> &
  Pick<
    Schemas['PublishedReportItem'],
    | 'id'
    | 'slug'
    | 'country_id'
    | 'title'
    | 'summary'
    | 'author_ids'
    | 'tags'
    | 'content'
    | 'show_past_versions'
    | 'saved_report'
    | 'version'
    | 'versions'
    | 'updated_at'
    | 'report'
    | 'image_credit'
    | 'hide_header_image'
  >;

type ContentBlock = PublishedReportShown['content'][number];
type OfferedBlock =
  | Extract<ContentBlock, { type: 'markdown' }>
  | (Extract<ContentBlock, { type: 'output' }> & { output: OutputCardKey });

/** One block of the page, drawn as its readers see it, for an editor to put its controls around. */
export interface DrawnBlock {
  /** The block's place in the page's `content`. */
  position: number;
  block: OfferedBlock;
  /** The block as its readers see it. */
  drawn: ReactNode;
  /** A half-width card's row, with `beside` in place of the text beside the card. */
  drawWithBeside?: (beside: ReactNode) => ReactNode;
}

export interface PublishedReportContentProperties {
  shown: PublishedReportShown;
  /** The page's authors, in its order. */
  authors: ArticleAuthor[];
  /** Draws one card of the report. */
  Card: ComponentType<PublishedReportCardProperties>;
  /**
   * Draws the page's blocks, for an editor: without it, they are drawn one
   * after another, as their readers see them.
   */
  drawBlocks?: (blocks: DrawnBlock[]) => ReactNode;
  /**
   * The picture's address, for the author's preview, which shows the copy
   * its picture field read (null while there is none). Without it, the page
   * reads its picture from the public address, which browsers may keep for
   * 5 minutes.
   */
  imageAddress?: string | null;
}

/** "Try again" on a card reads again; nothing here starts a calculation. */
const NO_RERUN: ReportRerun = {
  state: { status: 'idle' },
  rerun: async () => {},
  canRerun: false,
};

/**
 * The narrowest that a half-width card and the text beside it may each be:
 * in a narrower column, the text goes below the card.
 */
const HALF_WIDTH_MINIMUM = '300px';
const HALF_WIDTH_GAP = spacing['2xl'];
/**
 * The key of a block's drawing where each block has an element of its own,
 * keyed by the block, as in the author's editing blocks.
 */
const OWN_ELEMENT_KEY = 'block';

const halfWidthRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, max(${HALF_WIDTH_MINIMUM}, calc((100% - ${HALF_WIDTH_GAP}) / 2))), 1fr))`,
  // Where the text goes below the card, their own margins are the gap.
  columnGap: HALF_WIDTH_GAP,
};

/**
 * A day in full, as the report's country writes it and the same for every
 * reader: "December 18, 2026" in the US, "18 December 2026" in the UK.
 */
function fullDate(timestamp: string, countryId: PublishedReportShown['country_id']): string {
  return new Date(timestamp).toLocaleDateString(localeCode(countryId), {
    dateStyle: 'long',
    timeZone: 'UTC',
  });
}

/** The blocks this report's page can show: every text, and each card of the report or its households. */
function offeredBlocks({ content, report, country_id: countryId }: PublishedReportShown) {
  return content.filter(
    (block): block is OfferedBlock =>
      block.type === 'markdown' || drawsCard(block, report, countryId)
  );
}

/** The texts of the page, in its order: the author's own, and those beside cards. */
function textsOf(blocks: OfferedBlock[]): string[] {
  return blocks.map(textOf).filter(Boolean);
}

/** A block's text: the author's own, or the text beside a card; empty for a card without one. */
function textOf(block: OfferedBlock): string {
  return block.type === 'markdown' ? block.markdown : (block.side_text ?? '');
}

/** Each block's text, in the page's order, with its footnotes' numbers on the page. */
function numberedTexts(blocks: OfferedBlock[]) {
  const texts = blocks.map(textOf);
  const numbers = pageFootnoteNumbers(texts);
  return texts.map((markdown, position) => ({ markdown, footnoteNumbers: numbers[position] }));
}

function wordsOf(blocks: OfferedBlock[]): number {
  const captions = blocks.flatMap((block) =>
    block.type === 'output' && block.caption ? [block.caption] : []
  );
  return [...textsOf(blocks), ...captions].join(' ').split(/\s+/).filter(Boolean).length;
}

/** The page's tags, each with the name the website's research page gives it. */
function tagLinksOf({ tags, country_id: countryId }: PublishedReportShown): ArticleTagLink[] {
  return tags.flatMap((tag) => {
    if (Object.hasOwn(topicLabels, tag)) {
      return [
        { label: getTopicLabel(tag, countryId), href: `/${countryId}/research?topics=${tag}` },
      ];
    }
    return Object.hasOwn(locationLabels, tag)
      ? [{ label: locationLabels[tag], href: `/${countryId}/research?locations=${tag}` }]
      : [];
  });
}

/** A link to the research page, which the website draws, whichever host this page is on. */
function ResearchLink({ href, children, ...linkProperties }: ArticleLinkProps) {
  return (
    <a {...linkProperties} href={`${WEBSITE_ORIGIN}${href}`}>
      {children}
    </a>
  );
}

/** What the views inside a card read from the page around them. */
function ReportProviders({
  shown: { report, version, country_id: countryId },
  children,
}: {
  shown: PublishedReportShown;
  children: ReactNode;
}) {
  // The cards that read the report themselves find it as the server read it.
  const cachedReport = useMemo(() => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      v2ReportQueryKeys.report(countryId, report.id, version.run_id),
      report
    );
    return dehydrate(queryClient);
  }, [countryId, report, version.run_id]);
  const isBudgetWindow = report.kind === 'budget_window';
  return (
    <HydrationBoundary state={cachedReport}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <ReportRerunContext.Provider value={NO_RERUN}>
          <V2BudgetWindowContext.Provider value={isBudgetWindow ? report.id : null}>
            <V2BudgetWindowRunContext.Provider value={isBudgetWindow ? version.run_id : null}>
              {children}
            </V2BudgetWindowRunContext.Provider>
          </V2BudgetWindowContext.Provider>
        </ReportRerunContext.Provider>
      </ReportCalculationRoutesContext.Provider>
    </HydrationBoundary>
  );
}

const detailsStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: spacing.sm,
  marginTop: spacing['4xl'],
  paddingTop: spacing.lg,
  borderTop: `1px solid ${colors.border.light}`,
  fontFamily: typography.fontFamily.primary,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
};
const noteStyle: CSSProperties = { margin: 0, fontStyle: 'italic' };
const detailsLinkStyle: CSSProperties = { color: colors.primary[600] };
const olderVersionStyle: CSSProperties = {
  ...noteStyle,
  fontSize: typography.fontSize.base,
  color: colors.text.secondary,
};

/** The version that a reader of the page's address without `?run=` sees: the newest. */
function newestVersion(versions: PublishedReportShown['versions']) {
  return versions.reduce<PublishedReportShown['version'] | undefined>(
    (newest, listed) =>
      !newest || Date.parse(listed.published_at) > Date.parse(newest.published_at)
        ? listed
        : newest,
    undefined
  );
}

/** Says, on an older version, that it is one and when it was published, and links to the newest. */
function OlderVersionNotice({ shown }: { shown: PublishedReportShown }) {
  return (
    <p style={olderVersionStyle}>
      You’re viewing a previous version of this report from{' '}
      {fullDate(shown.version.published_at, shown.country_id)}. View the latest version{' '}
      <a href={publishedReportPath(shown.country_id, shown.slug)} style={detailsLinkStyle}>
        here
      </a>
      .
    </p>
  );
}

type CalculatedVersions = Partial<
  Pick<PublishedReportShown['version'], 'policyengine_version' | 'country_package_version'>
>;

/**
 * "policyengine.py v. 6.25.2 and policyengine-us 1.653.0", naming only the
 * versions known: API v2 gives null for one it didn't record. Empty when
 * neither is.
 */
function versionsText(versions: CalculatedVersions, countryPackage: string) {
  return [
    versions.policyengine_version && `policyengine.py v. ${versions.policyengine_version}`,
    versions.country_package_version && `${countryPackage} ${versions.country_package_version}`,
  ]
    .filter(Boolean)
    .join(' and ');
}

/** Which versions calculated a household on the page, when they aren't the page's own. */
function HouseholdVersions({
  countryId,
  countryPackage,
  household,
  pageVersions,
}: {
  countryId: string;
  countryPackage: string;
  household: CardHousehold;
  /** The versions that calculated the page's report, in words. */
  pageVersions: string;
}) {
  const { data } = useV2ReportAtRun(countryId, household.report_id, household.run_id);
  const householdVersions = data?.run ? versionsText(data.run, countryPackage) : '';
  return householdVersions && householdVersions !== pageVersions
    ? `${household.name} was calculated with ${householdVersions}. `
    : null;
}

/** What calculated the report, when it was published, its other versions, and the report itself. */
function ReportDetails({
  shown,
  households,
}: {
  shown: PublishedReportShown;
  /** The households whose cards the page draws. */
  households: CardHousehold[];
}) {
  const { country_id: countryId, version, versions } = shown;
  const countryPackage = `policyengine-${countryId}`;
  const calculatedWith = versionsText(version, countryPackage);
  return (
    <div style={detailsStyle}>
      <p style={noteStyle}>
        {calculatedWith && `Calculated with ${calculatedWith}. `}
        {households.map((household) => (
          <HouseholdVersions
            key={household.report_id}
            countryId={countryId}
            countryPackage={countryPackage}
            household={household}
            pageVersions={calculatedWith}
          />
        ))}
        {`Published ${fullDate(version.published_at, shown.country_id)}.`}
      </p>
      {shown.show_past_versions && versions.length > 1 && (
        <nav aria-label="Versions of this page">
          <p style={noteStyle}>You can open older versions of this page:</p>
          <ul
            style={{
              margin: 0,
              paddingLeft: spacing.xl,
              listStyleType: 'disc',
            }}
          >
            {versions.map((listed) => {
              const isShown = listed.run_id === version.run_id;
              return (
                <li key={listed.run_id}>
                  <a
                    href={publishedReportPath(countryId, shown.slug, listed.run_id)}
                    aria-current={isShown ? 'page' : undefined}
                    style={{
                      ...detailsLinkStyle,
                      fontWeight: isShown
                        ? typography.fontWeight.semibold
                        : typography.fontWeight.normal,
                    }}
                  >
                    {fullDate(listed.published_at, shown.country_id)}
                  </a>
                  {listed.country_package_version &&
                    `, ${countryPackage} ${listed.country_package_version}`}
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      <p style={{ margin: 0 }}>
        <a
          href={`${CALCULATOR_URL}/${countryId}/report/${shown.id}?run=${version.run_id}`}
          style={detailsLinkStyle}
        >
          Open this report in PolicyEngine
        </a>
      </p>
    </div>
  );
}

/** A published report, laid out as a research post. */
export function PublishedReportContent({
  shown,
  authors,
  Card,
  drawBlocks,
  imageAddress,
}: PublishedReportContentProperties) {
  const blocks = useMemo(() => offeredBlocks(shown), [shown]);
  const households = useMemo(() => householdsOnPage(blocks), [blocks]);
  const picture =
    imageAddress !== undefined
      ? imageAddress
      : shown.image
        ? publishedReportImagePath(shown.country_id, shown.id)
        : null;
  // The texts number their footnotes together, and the page lists them after the last.
  const blockTexts = useMemo(() => numberedTexts(blocks), [blocks]);
  const newest = newestVersion(shown.versions);
  const isOlderVersion = newest !== undefined && newest.run_id !== shown.version.run_id;
  const baseline = shown.saved_report.baseline_reform;
  const baselineName = baseline ? (baseline.name ?? 'Untitled reform') : null;

  const drawCard = (block: Extract<OfferedBlock, { type: 'output' }>, key: Key) => (
    <Card
      key={key}
      cardKey={block.output}
      fullWidth={block.width !== 'half'}
      caption={block.caption}
      countryId={shown.country_id}
      report={shown.report}
      version={shown.version}
      baselineName={baselineName}
      household={block.household}
      chart={block.chart}
    />
  );
  const drawHalfWidthRow = (card: ReactNode, beside: ReactNode, key: Key) => (
    <div key={key} style={halfWidthRowStyle}>
      <div style={{ minWidth: 0 }}>{card}</div>
      <div style={{ minWidth: 0 }}>{beside}</div>
    </div>
  );
  /**
   * One block. `key` tells it apart from the blocks beside it: its position,
   * or, where each block has an element of its own, the same for every block,
   * so that a block that moves is not drawn again from scratch.
   */
  const drawBlock = (block: OfferedBlock, position: number, key: Key = position) => {
    const { footnoteNumbers } = blockTexts[position];
    if (block.type === 'markdown') {
      return (
        <ArticleMarkdown
          key={key}
          markdown={block.markdown}
          footnoteNumbers={footnoteNumbers}
          hideFootnotes
        />
      );
    }
    const card = drawCard(block, key);
    if (block.width !== 'half') {
      return card;
    }
    const beside = block.side_text && (
      <ArticleMarkdown markdown={block.side_text} footnoteNumbers={footnoteNumbers} hideFootnotes />
    );
    return drawHalfWidthRow(card, beside, key);
  };
  // `offeredBlocks` keeps the page's own blocks, so each is found in its content.
  const drawnBlocks = (): DrawnBlock[] => {
    let next = 0;
    return blocks.map((block, position) => {
      next = shown.content.indexOf(block, next) + 1;
      return {
        position: next - 1,
        block,
        drawn: drawBlock(block, position, OWN_ELEMENT_KEY),
        drawWithBeside:
          block.type === 'output' && block.width === 'half'
            ? (beside) =>
                drawHalfWidthRow(drawCard(block, OWN_ELEMENT_KEY), beside, OWN_ELEMENT_KEY)
            : undefined,
      };
    });
  };

  return (
    <ReportProviders shown={shown}>
      <ArticleLayout
        title={shown.title ?? ''}
        description={shown.summary}
        // A page that hides its picture at the top, as a research post with
        // hideHeaderImage does, still has it on its card and as its og:image.
        image={picture && !shown.hide_header_image ? picture : undefined}
        notice={isOlderVersion ? <OlderVersionNotice shown={shown} /> : undefined}
        date={fullDate(shown.updated_at, shown.country_id)}
        readingTime={readingTimeForWords(wordsOf(blocks))}
        authors={authors}
        tagLinks={tagLinksOf(shown)}
        contentsMarkdown={textsOf(blocks).join('\n\n')}
        imageCredit={shown.image_credit ?? undefined}
        // As a research post with hideHeaderImage: the picture shows only on its card.
        compactHeading={shown.hide_header_image}
        countryId={shown.country_id}
        Link={ResearchLink}
      >
        {drawBlocks
          ? drawBlocks(drawnBlocks())
          : blocks.map((block, position) => drawBlock(block, position))}
        <ArticleFootnotes texts={blockTexts} />
        <ReportDetails shown={shown} households={households} />
      </ArticleLayout>
    </ReportProviders>
  );
}
