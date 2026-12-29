import type { HouseholdColourClass } from '@/components/flagship/report/survey-households/householdValues';
import { colors, spacing, typography } from '@/designTokens';

/** The swatch's side, in pixels, as in the winners and losers chart's legend. */
const SWATCH = 12;

/** What each colour of a chart of survey households means, below the chart. */
export default function HouseholdLegend({ classes }: { classes: readonly HouseholdColourClass[] }) {
  return (
    <ul
      aria-label="Legend"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: `${spacing.sm} ${spacing.lg}`,
        margin: 0,
        padding: `0 ${spacing.lg}`,
        listStyle: 'none',
        fontFamily: typography.fontFamily.primary,
        fontSize: typography.fontSize.xs,
        color: colors.text.secondary,
      }}
    >
      {classes.map(({ label, colour }) => (
        <li key={label} style={{ display: 'flex', gap: spacing.sm }}>
          <span
            aria-hidden
            style={{
              flex: 'none',
              width: SWATCH,
              height: SWATCH,
              marginTop: 2,
              borderRadius: spacing.radius.chip,
              background: colour,
            }}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}
