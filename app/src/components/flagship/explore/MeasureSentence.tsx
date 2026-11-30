import { IconChevronDown } from '@tabler/icons-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { BaselineMetricKey } from '@/libs/flagship/explore/baselineData';
import { themeMetrics, THEMES, type ExploreMetric } from '@/libs/flagship/explore/exploreMetrics';

interface MeasureSentenceProps {
  metric: ExploreMetric;
  /** The formatted value for the place, or none where the file has no value. */
  value?: string;
  onChange: (key: BaselineMetricKey) => void;
}

export function themeLabel(metric: ExploreMetric): string {
  return THEMES.find((theme) => theme.key === metric.theme)?.label ?? '';
}

/**
 * The page's one statement, "11.9% of people are in poverty", whose
 * words are the measure picker: they open every measure, grouped by
 * theme.
 */
export default function MeasureSentence({ metric, value, onChange }: MeasureSentenceProps) {
  return (
    <p
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: `${spacing.xs} ${spacing.md}`,
        margin: 0,
        fontSize: 'clamp(15px, 1.3vw, 18px)',
        lineHeight: 1.25,
        fontWeight: typography.fontWeight.medium,
      }}
    >
      {value && (
        <strong
          style={{
            fontSize: 'clamp(40px, 4.6vw, 64px)',
            fontWeight: typography.fontWeight.bold,
            lineHeight: 0.95,
            letterSpacing: '-0.04em',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </strong>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Measure: ${themeLabel(metric)}, ${metric.label}. Change the measure`}
            className="tw:cursor-pointer tw:hover:text-primary-900"
            style={{
              // Beside the value, on up to two lines, so the two read as one sentence.
              display: 'inline-block',
              maxWidth: '32ch',
              padding: 0,
              border: 0,
              background: 'none',
              textDecoration: 'underline',
              textDecorationThickness: 1.5,
              textUnderlineOffset: 4,
              color: colors.primary[700],
              font: 'inherit',
              fontWeight: typography.fontWeight.semibold,
              textAlign: 'left',
              lineHeight: 1.15,
            }}
          >
            {metric.valueLabel}
            <IconChevronDown
              size={16}
              aria-hidden
              style={{ display: 'inline', marginLeft: 6, verticalAlign: '-0.1em' }}
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="tw:max-h-[70vh] tw:w-[min(720px,calc(100vw-32px))] tw:overflow-y-auto"
          style={{ padding: spacing.lg }}
        >
          <DropdownMenuRadioGroup
            value={metric.key}
            onValueChange={(key) => onChange(key as BaselineMetricKey)}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: `${spacing.md} ${spacing.lg}`,
            }}
          >
            {THEMES.map((theme) => (
              <div key={theme.key} role="group" aria-label={theme.label}>
                <div
                  style={{
                    marginBottom: 4,
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.semibold,
                    color: colors.text.secondary,
                  }}
                >
                  {theme.label}
                </div>
                {themeMetrics(theme.key).map((m) => (
                  <DropdownMenuRadioItem key={m.key} value={m.key} className="tw:cursor-pointer">
                    {m.label}
                  </DropdownMenuRadioItem>
                ))}
              </div>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </p>
  );
}
