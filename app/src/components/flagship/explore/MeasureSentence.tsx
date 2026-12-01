import { Title } from '@/components/ui';
import { typography } from '@/designTokens';
import type { ExploreMetric } from '@/libs/flagship/explore/exploreMetrics';

interface MeasureSentenceProps {
  /** The place as the sentence names it: "the United States", "Ohio", "OH-09". */
  place: string;
  metric: ExploreMetric;
  /** The formatted value for the place, or none where the file has no value. */
  value?: string;
}

/**
 * The page's headline, one sentence on one baseline: "In the United
 * States, 11.9% of people are in poverty". The measure picker under it
 * changes the measure.
 */
export default function MeasureSentence({ place, metric, value }: MeasureSentenceProps) {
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
      {metric.valueLabel}
    </Title>
  );
}
