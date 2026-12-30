import { TOOLTIP_STYLE } from '@/components/charts';
import type { MarkedCircle } from '@/components/flagship/report/survey-households/HouseholdRing';
import type { HouseholdCardRow } from '@/components/flagship/report/survey-households/householdValues';
import { colors, spacing, typography } from '@/designTokens';

/** The card's greatest width, in pixels: it fits a chart in a phone 375 px wide. */
const CARD_WIDTH = 288;
/** Between a circle's edge and its card. */
const CARD_GAP = 12;

interface HouseholdCardProps {
  rows: readonly HouseholdCardRow[];
  /** The circle the card is of. */
  circle: MarkedCircle;
  /** The chart's size, in pixels. */
  chart: { width: number; height: number };
}

/**
 * The card of the household under the pointer or the finger, beside its
 * circle, which `HouseholdRing` marks. It is above or below the circle,
 * whichever has more room, and never past the chart's sides, so it doesn't
 * cover the circle it is of. A pointer goes through it to the chart.
 */
export default function HouseholdCard({ rows, circle, chart }: HouseholdCardProps) {
  const cardWidth = Math.min(CARD_WIDTH, chart.width);
  const left = Math.min(Math.max(circle.x - cardWidth / 2, 0), chart.width - cardWidth);
  const distanceFromCentre = circle.radius + CARD_GAP;
  return (
    <div
      role="tooltip"
      aria-label="Household"
      style={{
        ...TOOLTIP_STYLE,
        position: 'absolute',
        zIndex: 1,
        left,
        width: cardWidth,
        ...(circle.y > chart.height / 2
          ? { bottom: chart.height - circle.y + distanceFromCentre }
          : { top: circle.y + distanceFromCentre }),
        fontFamily: typography.fontFamily.primary,
        fontSize: typography.fontSize.xs,
        pointerEvents: 'none',
      }}
    >
      <dl style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs, margin: 0 }}>
        {rows.map(({ label, value }) => (
          <div
            key={label}
            style={{ display: 'flex', justifyContent: 'space-between', gap: spacing.md }}
          >
            <dt style={{ color: colors.text.secondary }}>{label}</dt>
            <dd
              style={{
                margin: 0,
                textAlign: 'right',
                fontWeight: typography.fontWeight.medium,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
