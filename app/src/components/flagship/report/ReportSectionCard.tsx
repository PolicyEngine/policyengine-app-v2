import { useId, type CSSProperties, type ReactNode } from 'react';
import type { Icon } from '@tabler/icons-react';
import {
  ReportCardIcon,
  reportCardStyle,
  reportCardTitleStyle,
} from '@/components/flagship/report/ReportCard';
import ShareChartButton, { type ShownChart } from '@/components/flagship/report/ShareChartButton';
import { useSharedChart } from '@/contexts/SharedChartContext';
import { colors, spacing, typography } from '@/designTokens';

/** Each background a card may have, so that cards side by side are told apart. */
const TONES: Record<'plain' | 'teal' | 'blue', string> = {
  plain: colors.background.primary,
  teal: colors.primary[50],
  blue: colors.secondary[50],
};

/**
 * The columns that share a row of cards equally where all of them fit: no
 * column is narrower than that share, so no more fit. On a phone, each card
 * takes a row.
 */
export function reportCardColumns(mostColumns: number): CSSProperties {
  const equalShare = `(100% - ${mostColumns - 1} * ${spacing.lg}) / ${mostColumns}`;
  return {
    display: 'grid',
    gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, max(250px, ${equalShare})), 1fr))`,
    gap: spacing.lg,
  };
}

/**
 * A card of a report's Overview that opens one of the report's tabs. Its
 * content is spans only, because the whole card is a button.
 */
export default function ReportSectionCard({
  title,
  icon,
  action,
  tone = 'plain',
  lead = false,
  share,
  onOpen,
  children,
}: {
  title: string;
  icon: Icon;
  /** What a click does, in the card's bottom left corner: "Explore districts". */
  action: string;
  tone?: 'plain' | 'teal' | 'blue';
  /** The Overview's first card of results: it takes a whole row, and has a shadow. */
  lead?: boolean;
  /** What the card shows, as a link names it; the card has "Share" with it. */
  share?: ShownChart;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const contentId = useId();
  const { ref: linkedCardRef } = useSharedChart(share?.card, share?.positions[0]);
  const gridColumn = lead ? '1 / -1' : undefined;
  const card = (
    <button
      type="button"
      onClick={onOpen}
      aria-label={action}
      // Its label takes the place of its text, so its figures are read after it.
      aria-describedby={children ? contentId : undefined}
      className="tw:group tw:hover:shadow-md tw:transition-all tw:hover:-translate-y-0.5 tw:motion-reduce:transform-none tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2"
      style={{
        ...reportCardStyle,
        gap: spacing.lg,
        gridColumn,
        width: '100%',
        textAlign: 'left',
        cursor: 'pointer',
        fontFamily: 'inherit',
        color: colors.text.primary,
        background: TONES[tone],
        boxShadow: lead ? `0 ${spacing.xs} ${spacing.xl} ${colors.gray[100]}` : undefined,
      }}
    >
      <span style={{ ...reportCardTitleStyle, width: '100%', alignSelf: 'flex-start' }}>
        <ReportCardIcon icon={icon} />
        {title}
      </span>
      <span
        style={{
          flex: 1,
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.lg,
        }}
      >
        {children && (
          <span id={contentId} style={{ display: 'contents' }}>
            {children}
          </span>
        )}
        <span
          style={{
            marginTop: 'auto',
            color: colors.primary[700],
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.medium,
          }}
        >
          {action} →
        </span>
      </span>
    </button>
  );
  if (!share) {
    return card;
  }
  return (
    // The whole card is a button, so its "Share" is beside it, over its top right corner.
    <div ref={linkedCardRef} style={{ position: 'relative', minWidth: 0, gridColumn }}>
      {card}
      <ShareChartButton {...share} className="tw:absolute tw:top-xl tw:right-xl" />
    </div>
  );
}
