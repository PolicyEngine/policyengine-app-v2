import { TOOLTIP_STYLE } from '@/components/charts';
import type { HouseholdCardRow } from '@/components/flagship/report/survey-households/householdValues';
import { colors, spacing, typography } from '@/designTokens';

/** The card's greatest width, in pixels: it fits a chart in a phone 375 px wide. */
const CARD_WIDTH = 288;
/** Between a circle's edge and its card. */
const CARD_GAP = 12;
/** Between a circle's edge and the ring that marks it. */
const RING_GAP = 3;

interface HouseholdCardProps {
  rows: readonly HouseholdCardRow[];
  /** The circle the card is of, in pixels from the chart's top left corner. */
  circle: { x: number; y: number; radius: number };
  /** The chart's size, in pixels. */
  chart: { width: number; height: number };
}

/**
 * The card of the household under the pointer or the finger, beside its
 * circle, with a ring around the circle. It is above or below the circle,
 * whichever has more room, and never past the chart's sides, so it doesn't
 * cover the circle it is of. A pointer goes through it to the chart.
 */
export default function HouseholdCard({ rows, circle, chart }: HouseholdCardProps) {
  const cardWidth = Math.min(CARD_WIDTH, chart.width);
  const left = Math.min(Math.max(circle.x - cardWidth / 2, 0), chart.width - cardWidth);
  const distanceFromCentre = circle.radius + CARD_GAP;
  const ringRadius = circle.radius + RING_GAP;
  return (
    <>
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: circle.x - ringRadius,
          top: circle.y - ringRadius,
          width: 2 * ringRadius,
          height: 2 * ringRadius,
          border: `2px solid ${colors.black}`,
          borderRadius: '50%',
          boxShadow: `0 0 0 1px ${colors.white}`,
          pointerEvents: 'none',
        }}
      />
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
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto auto',
            columnGap: spacing.md,
            rowGap: spacing.xs,
            margin: 0,
          }}
        >
          {rows.map(({ label, value }) => (
            <div key={label} style={{ display: 'contents' }}>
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
    </>
  );
}
