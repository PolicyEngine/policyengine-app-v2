import { IconChevronDown } from '@tabler/icons-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Title,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { BaselineMetricKey } from '@/libs/flagship/explore/baselineData';
import { themeMetrics, THEMES, type ExploreMetric } from '@/libs/flagship/explore/exploreMetrics';

interface MeasureSentenceProps {
  /** The place as the sentence names it: "the United States", "Ohio", "OH-09". */
  place: string;
  metric: ExploreMetric;
  /** The formatted value for the place, or none where the file has no value. */
  value?: string;
  onChange: (key: BaselineMetricKey) => void;
}

/**
 * The page's headline, one sentence on one baseline: "In the United
 * States, 11.9% of people are in poverty". The measure's words are the
 * measure picker: they open every measure, grouped by theme.
 */
export default function MeasureSentence({ place, metric, value, onChange }: MeasureSentenceProps) {
  return (
    <Title
      order={1}
      style={{
        margin: 0,
        fontSize: 'clamp(21px, 2.1vw, 30px)',
        lineHeight: 1.25,
        letterSpacing: '-0.02em',
        fontWeight: typography.fontWeight.medium,
      }}
    >
      In {place}
      {value ? ', ' : ': '}
      {value && (
        // The key figure, by weight only: the sentence has one size.
        <strong style={{ fontWeight: typography.fontWeight.bold }}>{value}</strong>
      )}{' '}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <span
            role="button"
            tabIndex={0}
            title="Change the measure"
            className="tw:cursor-pointer tw:rounded-sm tw:hover:text-primary-900 tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-primary-600"
            style={{
              // Plain inline text, so a long measure goes on to the next line as a sentence does.
              textDecoration: 'underline',
              textDecorationThickness: 1.5,
              textUnderlineOffset: 5,
              color: colors.primary[700],
              fontWeight: typography.fontWeight.semibold,
            }}
          >
            {metric.valueLabel}
            <IconChevronDown
              size={16}
              aria-hidden
              style={{ display: 'inline', marginLeft: 6, verticalAlign: '-0.1em' }}
            />
          </span>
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
    </Title>
  );
}
