import { useId, useMemo } from 'react';
import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import {
  DECILE_COUNT,
  layoutChanges,
  percentAxis,
  percentPosition,
  type ChangeLayoutInput,
} from '@/components/flagship/report/survey-households/changeLayout';
import HouseholdCanvas from '@/components/flagship/report/survey-households/HouseholdCanvas';
import HouseholdLegend from '@/components/flagship/report/survey-households/HouseholdLegend';
import {
  CLASSES_WITHOUT_CHANGES,
  householdChanges,
  householdColours,
  householdSizes,
  unchangedShares,
  type HouseholdColourChoice,
  type HouseholdSizeChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import {
  useCircleLayout,
  type CircleLayoutMethod,
} from '@/components/flagship/report/survey-households/useCircleLayout';
import { useElementSize } from '@/components/flagship/report/survey-households/useElementSize';
import { Stack } from '@/components/ui';
import { usePhoneLayout } from '@/contexts/ColumnWidthContext';
import { colors, spacing, typography } from '@/designTokens';
import { formatNumber } from '@/utils/formatters';

/** Left of the circles: the percentages' labels, in pixels. "−100%" fits it. */
const AXIS_WIDTH = 44;

const CHANGE_LAYOUT: CircleLayoutMethod<ChangeLayoutInput> = {
  layOut: layoutChanges,
  startWorker: () =>
    new Worker(new URL('./changeLayout.worker.ts', import.meta.url), { type: 'module' }),
  onlyResized: (last, next) => last.percents === next.percents && last.sizes === next.sizes,
};

/** "+5%", "0%", "−5%". */
const tickLabel = (percent: number) =>
  `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent)}%`;

const DECILE_LABELS = Array.from({ length: DECILE_COUNT }, (_, column) => String(column + 1));

/** "86%". Never "100%" for a share below it, nor "0%" for one above it. */
function shareLabel(share: number | null): string {
  if (share === null) {
    return '–';
  }
  const percent = Math.round(share * 100);
  return `${share > 0 && share < 1 ? Math.min(Math.max(percent, 1), 99) : percent}%`;
}

/** A value under each column, and the row's name under them. */
function ColumnRow({
  name,
  values,
  saysDecile,
}: {
  name: string;
  values: string[];
  /** Whether a screen reader hears each column's decile before its value. */
  saysDecile?: boolean;
}) {
  const isPhone = usePhoneLayout();
  const nameId = useId();
  const style = {
    fontFamily: typography.fontFamily.primary,
    fontSize: isPhone ? 10 : typography.fontSize.xs,
    lineHeight: 1.4,
    color: colors.text.secondary,
    textAlign: 'center',
  } as const;
  return (
    <div style={{ ...style, marginLeft: AXIS_WIDTH }}>
      <ul
        aria-labelledby={nameId}
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${DECILE_COUNT}, 1fr)`,
          margin: 0,
          padding: 0,
          listStyle: 'none',
        }}
      >
        {values.map((value, column) => (
          <li key={DECILE_LABELS[column]}>
            {saysDecile && <span className="tw:sr-only">Decile {DECILE_LABELS[column]}: </span>}
            {value}
          </li>
        ))}
      </ul>
      <div id={nameId} style={{ color: colors.text.primary }}>
        {name}
      </div>
    </div>
  );
}

interface HouseholdChangeChartProps {
  households: V2SurveyHouseholds;
  size: HouseholdSizeChoice;
  colour: HouseholdColourChoice;
  /** The code of the state whose households are coloured, by state. */
  highlightedState: string;
}

/**
 * One circle for each survey household whose net income changes, in its
 * income decile's column, at its change as a percentage of its net income
 * before the reform. Circles spread to either side of a column's middle where
 * they would overlap. Households with no change would hide the others, as
 * most reforms leave most households as they were: each column says instead
 * what share of its decile they are. A canvas and a card, as in the chart by
 * income.
 */
export default function HouseholdChangeChart({
  households,
  size,
  colour,
  highlightedState,
}: HouseholdChangeChartProps) {
  const isPhone = usePhoneLayout();
  const { element: plot, size: plotSize } = useElementSize();

  const changes = useMemo(() => householdChanges(households), [households]);
  const axis = useMemo(() => percentAxis(changes), [changes]);
  const drawnCount = useMemo(
    () => changes.columns.filter((column) => column >= 0).length,
    [changes]
  );
  const sizes = useMemo(() => householdSizes(households, size), [households, size]);
  const unchanged = useMemo(
    () => unchangedShares(households, changes, sizes),
    [households, changes, sizes]
  );
  const colours = useMemo(
    () => householdColours(households, colour, highlightedState),
    [households, colour, highlightedState]
  );
  const layoutInput = useMemo(
    () => (plotSize ? { ...changes, axis, sizes, ...plotSize } : null),
    [changes, axis, sizes, plotSize]
  );
  const layout = useCircleLayout(layoutInput, CHANGE_LAYOUT);

  return (
    <Stack style={{ gap: spacing.md }}>
      <Stack style={{ gap: spacing.xs }}>
        <div style={{ position: 'relative', height: 'clamp(360px, 60svh, 720px)' }}>
          {plotSize &&
            axis.ticks.map((percent) => (
              <div
                key={percent}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: percentPosition(percent, axis, plotSize.height),
                  display: 'flex',
                  alignItems: 'center',
                  height: 0,
                }}
              >
                <span
                  style={{
                    flex: 'none',
                    width: AXIS_WIDTH,
                    paddingRight: 6,
                    textAlign: 'right',
                    fontFamily: typography.fontFamily.primary,
                    fontSize: isPhone ? 10 : typography.fontSize.xs,
                    color: colors.text.secondary,
                  }}
                >
                  {tickLabel(percent)}
                </span>
                <span
                  aria-hidden
                  style={{
                    flex: 1,
                    borderTop: `1px solid ${percent === 0 ? colors.gray[400] : colors.border.light}`,
                  }}
                />
              </div>
            ))}
          <div ref={plot} style={{ position: 'absolute', inset: `0 0 0 ${AXIS_WIDTH}px` }}>
            <HouseholdCanvas
              households={households}
              layout={layout}
              colours={colours}
              label={`${formatNumber(drawnCount, 'us')} ${drawnCount === 1 ? 'household' : 'households'} by change in net income and income decile`}
            />
          </div>
        </div>
        <ColumnRow name="Income decile" values={DECILE_LABELS} />
        <ColumnRow name="No change (not drawn)" values={unchanged.map(shareLabel)} saysDecile />
      </Stack>
      <HouseholdLegend
        classes={colours.classes.filter((colourClass) => !CLASSES_WITHOUT_CHANGES.has(colourClass))}
      />
    </Stack>
  );
}
