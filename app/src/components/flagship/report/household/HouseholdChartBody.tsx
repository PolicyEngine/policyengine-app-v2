import type { ReactNode } from 'react';
import { ChartWatermark } from '@/components/charts';
import { Text } from '@/components/ui';
import { colors, typography } from '@/designTokens';

/** The room under a household chart's plot, for its ticks and its axis title. */
export const HOUSEHOLD_CHART_BOTTOM = 40;

/**
 * A chart of a household across earnings in its card (ReportChartCard): the
 * plot takes the card's height, then the chart's mark, then what else belongs
 * under it, as a society-wide report's charts have them.
 */
export default function HouseholdChartBody({
  children,
  footer,
}: {
  children: ReactNode;
  /** Under the plot, e.g. "About this chart". */
  footer?: ReactNode;
}) {
  return (
    <div
      className="tw:motion-safe:fade-in-soft"
      style={{ display: 'flex', flexDirection: 'column', height: '100%' }}
    >
      <div style={{ flex: '1 1 auto', minHeight: 0 }}>{children}</div>
      <ChartWatermark />
      {footer}
    </div>
  );
}

/** What a chart's card shows where its chart would be: its progress, or why there is none. */
export function InPlaceOfChart({ children }: { children?: ReactNode }) {
  return (
    // A reason can name a variable, a long word without a space to break at.
    <div style={{ display: 'flex', height: '100%', overflowY: 'auto', overflowWrap: 'anywhere' }}>
      <div style={{ display: 'flex', justifyContent: 'center', width: '100%', margin: 'auto' }}>
        {children ?? (
          <Text
            role="alert"
            style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}
          >
            No variation data available
          </Text>
        )}
      </div>
    </div>
  );
}
