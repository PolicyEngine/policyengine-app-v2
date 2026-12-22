import type { ReactNode } from 'react';
import type { ReportMetric } from '@/components/flagship/ReportContents';
import { colors, spacing, typography } from '@/designTokens';

/**
 * A report's headline numbers, each over its label, with an optional note
 * below. Only spans, because the report's overview draws them in a button.
 */
export default function ReportHeadlineNumbers({
  metrics,
  note,
}: {
  metrics: ReportMetric[];
  /** Shown under the numbers, e.g. that they are stored estimates. */
  note?: ReactNode;
}) {
  return (
    <span style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.xl }}>
      {metrics.map((metric) => (
        <span
          key={metric.label}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: spacing.sm,
            borderLeft: `2px solid ${colors.primary[200]}`,
            paddingLeft: spacing.lg,
            flex: '1 1 130px',
          }}
        >
          <span
            style={{
              fontSize: typography.fontSize['4xl'],
              color: colors.text.primary,
              fontWeight: typography.fontWeight.semibold,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {metric.value}
          </span>
          <span style={{ color: colors.text.secondary, fontSize: typography.fontSize.xs }}>
            {metric.label}
          </span>
        </span>
      ))}
      {note && (
        <span
          style={{
            flexBasis: '100%',
            color: colors.text.secondary,
            fontSize: typography.fontSize.xs,
          }}
        >
          {note}
        </span>
      )}
    </span>
  );
}
