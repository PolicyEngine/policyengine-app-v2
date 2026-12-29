import { IconArrowDown, IconArrowUp, IconWallet } from '@tabler/icons-react';
import { effectColor } from '@/components/flagship/report/household/householdMoney';
import type { ReportMetric } from '@/components/flagship/ReportContents';
import { colors, spacing, typography } from '@/designTokens';

const ICON_TILE_SIZE = 48;
const ARROW_BADGE_SIZE = 32;

/**
 * A household's headline on a published page: who the household is, then its
 * first number, large, in the colour of a gain or a loss, with the others
 * beside it. A page can show it with a society-wide report's headline numbers
 * (`ReportHeadlineNumbers`), so it is a tinted panel, as app v2's household
 * overview was, to tell the two apart at a glance (Anthony, 2026-12-29).
 */
export default function HouseholdHeadline({
  summary,
  metrics: [headline, ...others],
  change,
}: {
  /** Who the household is, e.g. "Married · 2 children · California · 2026". */
  summary: string;
  metrics: ReportMetric[];
  /** The change in the household's net income; 0 without a reform. */
  change: number;
}) {
  const changed = Math.round(change);
  const Arrow = changed > 0 ? IconArrowUp : IconArrowDown;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: spacing.lg,
        padding: spacing.xl,
        background: `linear-gradient(135deg, ${colors.primary[50]} 0%, ${colors.white} 100%)`,
        border: `1px solid ${colors.primary[100]}`,
        borderRadius: spacing.radius.container,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <span
        aria-hidden
        style={{
          display: 'flex',
          flexShrink: 0,
          alignItems: 'center',
          justifyContent: 'center',
          width: ICON_TILE_SIZE,
          height: ICON_TILE_SIZE,
          background: colors.primary[100],
          borderRadius: spacing.radius.element,
        }}
      >
        <IconWallet size={28} stroke={1.5} color={colors.primary[700]} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p
          style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}
        >
          {summary}
        </p>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: `${spacing.lg} ${spacing['3xl']}`,
            marginTop: spacing.md,
          }}
        >
          <div style={{ flex: '1 1 220px' }}>
            <p
              style={{
                margin: 0,
                fontSize: typography.fontSize.xs,
                fontWeight: typography.fontWeight.medium,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: colors.text.secondary,
              }}
            >
              {headline.label}
            </p>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: spacing.sm,
                marginTop: spacing.xs,
                color: effectColor(changed),
              }}
            >
              {changed !== 0 && (
                <span
                  aria-hidden
                  style={{
                    display: 'flex',
                    flexShrink: 0,
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: ARROW_BADGE_SIZE,
                    height: ARROW_BADGE_SIZE,
                    background: changed > 0 ? colors.primary[100] : colors.gray[100],
                    borderRadius: '50%',
                  }}
                >
                  <Arrow size={20} stroke={2.5} />
                </span>
              )}
              <span
                style={{
                  fontSize: '2.5rem',
                  fontWeight: typography.fontWeight.bold,
                  fontVariantNumeric: 'tabular-nums',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.1,
                }}
              >
                {headline.value}
              </span>
            </div>
          </div>
          {others.map(({ value, label }) => (
            <div key={label} style={{ flex: '0 1 auto' }}>
              <p
                style={{
                  margin: 0,
                  fontSize: typography.fontSize.xl,
                  fontWeight: typography.fontWeight.semibold,
                  fontVariantNumeric: 'tabular-nums',
                  color: colors.text.primary,
                }}
              >
                {value}
              </p>
              <p
                style={{
                  margin: 0,
                  fontSize: typography.fontSize.xs,
                  color: colors.text.secondary,
                }}
              >
                {label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
