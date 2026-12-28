import type { ReactNode } from 'react';
import { TRIMMED_TO_LETTERS } from '@/components/flagship/report/coverText';
import { Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { UK_FISCAL_YEAR_NOTE } from '@/libs/flagship/draftLabels';

/**
 * The cover's padding, the same on every side, and the gap between its title
 * and details and its actions: the actions sit as far from the details as
 * from the bottom and left edges.
 */
const COVER_PADDING = spacing['2xl'];
/**
 * The least height of the cover's actions' row: a small Button's (its
 * `tw:h-8`), as every state of ReportCopyButton is (its tests check the
 * size). The row keeps it when empty, so a cover is as tall without its
 * actions as with a button alone, and nothing under it moves when the
 * button appears. A message under the button makes the row taller.
 */
const COVER_ACTIONS_MIN_HEIGHT = spacing['3xl'];
/**
 * Every button in the cover's actions' row, whichever page put it there,
 * drawn for the cover's dark background (Anthony's choice, 2026-12-25): a
 * faint white fill, a thin white border and white words, brighter on hover,
 * with a white focus ring. Each overrides the button's own variant, its
 * selector being the more specific. The hover is Tailwind's `hover:`, as
 * the buttons' own is, so it applies only where a pointer can hover. The
 * same buttons elsewhere on a page, on its light background, keep their
 * own look.
 */
const LIGHT_BUTTONS_ON_COVER = [
  'tw:[&_[data-slot=button]]:bg-white/10',
  'tw:[&_[data-slot=button]]:border',
  'tw:[&_[data-slot=button]]:border-white/25',
  'tw:[&_[data-slot=button]]:text-white',
  'tw:[&_[data-slot=button]]:shadow-none',
  'tw:[&_[data-slot=button]]:hover:bg-white/20',
  'tw:[&_[data-slot=button]]:focus-visible:border-white',
  'tw:[&_[data-slot=button]]:focus-visible:ring-white/50',
].join(' ');

/**
 * The top of a report's page, of either kind: its name, what it is compared
 * with, who it ran on with its year and its run's version and date, and the
 * reader's actions. ReportView draws it for a society-wide report's results,
 * V2EconomyReportPage for that report before it has any, and
 * SavedHouseholdReportPage for a household report in every state.
 */
export default function ReportCover({
  title,
  customBaselineLabel,
  customBaselineArchived = false,
  details = [],
  runDetails = [],
  actions,
}: {
  /** The report's name. */
  title: string;
  /** What the results are compared with, by name; current law when unset. */
  customBaselineLabel?: string | null;
  /** Whether that reform was archived since, as the cover then says after its name. */
  customBaselineArchived?: boolean;
  /**
   * Who the report ran on and its year, in the order shown, each after an
   * interpunct. Empty ones are left out.
   */
  details?: ReadonlyArray<string | null | undefined>;
  /** The run shown, after them: its .py version and the day it was calculated (`runDetailsParts`). */
  runDetails?: readonly string[];
  /**
   * In the cover's bottom row, under its title and every detail: in the
   * bottom left corner, as far from the details as from the bottom and left
   * edges. The row is there, at least a small button's height, with or
   * without them. Every `Button` in it is drawn light, for the cover's dark
   * background (LIGHT_BUTTONS_ON_COVER). Anything else in it styles itself
   * for that background; text in it outside its buttons should be trimmed
   * to its letters (TRIMMED_TO_LETTERS), as the cover's own is.
   */
  actions?: ReactNode;
}) {
  const isUK = useCurrentCountry() === 'uk';
  const shownDetails = details.filter(Boolean).join(' · ');
  const shownRunDetails = runDetails.join(' · ');
  const hasDetails = !!shownDetails || !!shownRunDetails;
  return (
    // The title, 16px above its details, and the details 8px apart, in one
    // column, each trimmed to its letters so that is the space between them,
    // then the actions' row in the bottom left corner: as tall as the actions, and
    // never less than a small button, so the row keeps that height when it's
    // empty. A detail that's missing leaves no gap.
    <header
      style={{
        display: 'grid',
        gridTemplateRows: `1fr minmax(${COVER_ACTIONS_MIN_HEIGHT}, min-content)`,
        rowGap: COVER_PADDING,
        borderRadius: spacing.radius.feature,
        padding: COVER_PADDING,
        background: `linear-gradient(105deg, ${colors.primary[900]} 0%, ${colors.primary[800]} 55%, ${colors.primary[700]} 100%)`,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignContent: 'space-around',
          gap: spacing.sm,
          minWidth: 0,
        }}
      >
        <Title
          order={1}
          style={{
            ...TRIMMED_TO_LETTERS,
            margin: 0,
            // The room its descenders hang into, before a detail's capitals.
            marginBottom: customBaselineLabel || hasDetails || isUK ? spacing.sm : 0,
            maxWidth: '32ch',
            overflowWrap: 'anywhere',
            color: colors.text.inverse,
            fontSize: `clamp(${typography.fontSize['3xl']}, 3.5vw, ${spacing['4xl']})`,
            lineHeight: typography.lineHeight.tight,
            letterSpacing: '-0.035em',
          }}
        >
          {title}
        </Title>
        {customBaselineLabel && (
          <Text style={{ ...TRIMMED_TO_LETTERS, margin: 0, color: colors.primary[100] }}>
            Compared with {customBaselineLabel}
            {customBaselineArchived && ' (archived)'}
          </Text>
        )}
        {hasDetails && (
          <Text
            style={{
              ...TRIMMED_TO_LETTERS,
              margin: 0,
              color: colors.primary[100],
              fontSize: typography.fontSize.sm,
            }}
          >
            {shownDetails}
            {shownDetails && shownRunDetails && ' · '}
            {shownRunDetails && <span>{shownRunDetails}</span>}
          </Text>
        )}
        {isUK && (
          <Text
            style={{
              ...TRIMMED_TO_LETTERS,
              margin: 0,
              color: colors.primary[100],
              fontSize: typography.fontSize.xs,
            }}
          >
            {UK_FISCAL_YEAR_NOTE}
          </Text>
        )}
      </div>
      {actions && <div className={LIGHT_BUTTONS_ON_COVER}>{actions}</div>}
    </header>
  );
}
