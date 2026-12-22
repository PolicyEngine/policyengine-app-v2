import { IconInfoCircle } from '@tabler/icons-react';
import { Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/**
 * On US reports with economy-wide results: which estimates readers
 * shouldn't rely on yet, and why. Remove it once the US data matches IRS
 * records of incomes that high.
 */
export default function HighIncomeNote() {
  return (
    <div
      role="note"
      style={{
        display: 'flex',
        gap: spacing.md,
        padding: `${spacing.md} ${spacing.lg}`,
        border: `1px solid ${colors.primary[200]}`,
        borderRadius: spacing.radius.feature,
        background: colors.primary[50],
      }}
    >
      <IconInfoCircle
        size={18}
        aria-hidden
        style={{ flexShrink: 0, marginTop: 2, color: colors.primary[600] }}
      />
      <Text
        style={{
          margin: 0,
          fontSize: typography.fontSize.sm,
          lineHeight: 1.5,
          color: colors.text.secondary,
        }}
      >
        Estimates for taxes on incomes above $1 million aren’t reliable right now, because the data
        behind them doesn’t match IRS records of incomes that high. We’re working on a fix.
      </Text>
    </div>
  );
}
