import { IconInfoCircle } from '@tabler/icons-react';
import { colors, spacing, typography } from '@/designTokens';
import type {
  BaselineBenchmark,
  BaselineReceipt,
  RegionLevel,
} from '@/libs/flagship/explore/baselineData';
import { DISTRICT_GAP, type ExploreMetric } from '@/libs/flagship/explore/exploreMetrics';

const termStyle = {
  fontSize: typography.fontSize.xs,
  color: colors.text.secondary,
  marginTop: spacing.sm,
};
const textStyle = {
  margin: '2px 0 0',
  fontSize: typography.fontSize.sm,
  color: colors.gray[700],
  lineHeight: 1.45,
};

/**
 * "How we measure this": what the number is, where it comes from, its limits, and where to read more.
 *
 * Not on the page for now: the Explore page does not render this section. The component and
 * its content (each measure's definition, data, limits, caveat and `gaps` in exploreMetrics.ts,
 * and the Census figure) stay here so the section can come back. To restore it, render it at
 * the end of PlaceMargin.
 */
export default function MethodNote({
  metric,
  level,
  combined,
  census,
  place,
  receipt,
}: {
  metric: ExploreMetric;
  /** True where the figure shown is every state combined, not the national data. */
  combined?: boolean;
  /** The Census Bureau's own figure for the place, where it publishes one. */
  census?: BaselineBenchmark;
  /** The place as a sentence names it: "the United States", "Ohio". */
  place?: string;
  /** The place's level: a district adds the gap every district figure has. */
  level: RegionLevel;
  /** What produced the figures; shown last, for those who need it. */
  receipt?: BaselineReceipt;
}) {
  const gaps = [...(metric.gaps ?? []), ...(level === 'district' ? [DISTRICT_GAP] : [])];
  const cautions = [
    ...(metric.caveat ? [metric.caveat] : []),
    ...(combined ? ['The figure for the United States is all states combined.'] : []),
  ];
  return (
    <details
      style={{
        marginTop: spacing.lg,
        paddingTop: spacing.md,
        borderTop: `1px solid ${colors.border.light}`,
      }}
    >
      <summary
        className="tw:cursor-pointer"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: spacing.xs,
          fontWeight: typography.fontWeight.medium,
          color: colors.gray[700],
          fontSize: typography.fontSize.sm,
        }}
      >
        <IconInfoCircle size={16} color={colors.primary[600]} aria-hidden />
        How we measure this
      </summary>
      <dl style={{ margin: 0 }}>
        {cautions.length > 0 && (
          <>
            <dt style={termStyle}>Before you quote this</dt>
            <dd style={textStyle}>{cautions.join(' ')}</dd>
          </>
        )}
        <dt style={termStyle}>Definition</dt>
        <dd style={textStyle}>{metric.definition}</dd>
        <dt style={termStyle}>Data</dt>
        <dd style={textStyle}>{metric.data}</dd>
        <dt style={termStyle}>Limits</dt>
        <dd style={textStyle}>{metric.limits}</dd>
        {census && (
          <>
            <dt style={termStyle}>Census Bureau figure</dt>
            <dd style={textStyle}>
              The Census Bureau measures {metric.format(census.value)}
              {place ? ` for ${place}` : ''} ({census.period}).{' '}
              <a
                href={census.url}
                target="_blank"
                rel="noreferrer"
                style={{ color: colors.text.link }}
              >
                {census.source}
              </a>
            </dd>
          </>
        )}
        {gaps.length > 0 && (
          <>
            <dt style={termStyle}>Known gaps</dt>
            <dd style={textStyle}>
              <ul style={{ margin: 0, paddingLeft: spacing.lg }}>
                {gaps.map((gap) => (
                  <li key={gap.text}>
                    {gap.text}{' '}
                    {gap.links.map((link, index) => (
                      <span key={link.href}>
                        {index > 0 && ', '}
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: colors.text.link, whiteSpace: 'nowrap' }}
                        >
                          {link.label}
                        </a>
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </dd>
          </>
        )}
        <dt style={termStyle}>Read more</dt>
        <dd style={textStyle}>
          <ul style={{ margin: 0, paddingLeft: spacing.lg }}>
            {metric.links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: colors.text.link }}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </dd>
        {receipt && (
          <>
            <dt style={termStyle}>Version</dt>
            <dd style={textStyle}>
              {receipt.model}, bundle {receipt.bundle}
              {receipt.computed_at ? `, computed ${receipt.computed_at}` : ''}
            </dd>
          </>
        )}
      </dl>
    </details>
  );
}
