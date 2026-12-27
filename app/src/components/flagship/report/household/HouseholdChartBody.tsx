import type { ReactNode } from 'react';
import { ChartWatermark } from '@/components/charts';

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
