import type { ReactElement } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { ImpactTooltip, TOOLTIP_STYLE } from '@/components/charts';
import {
  fitAxisTitle,
  fixedPlotHeight,
  getValueBarLayout,
  measureTextWidth,
  type ValueBarLayout,
} from '@/components/flagship/report/charts/barLayout';
import { categoryAxisProps } from '@/components/flagship/report/charts/categoryAxis';
import { ReportBarLabel } from '@/components/flagship/report/charts/ReportBarLabel';
import { usePlotSize } from '@/components/flagship/report/charts/usePlotSize';
import { colors } from '@/designTokens/colors';
import { spacing } from '@/designTokens/spacing';
import { typography } from '@/designTokens/typography';
import { CHART_EXPORT_KEEP, getYAxisLayout, RECHARTS_FONT_STYLE } from '@/utils/chartUtils';

/** One run of a report in a comparison: what its key calls it, and its results. */
export interface ComparedRun {
  key: string;
  output: SocietyWideReportOutput;
}

/** A bar's value and the label drawn at its end. */
export interface ComparedBar {
  value: number;
  label: string;
}

/** One run's bars, one for each category, in the categories' order. */
export interface ComparedRunBars {
  key: string;
  bars: readonly ComparedBar[];
}

export interface RunComparisonBarChartProps {
  /** The names under the bars. */
  categories: readonly string[];
  /** The runs, oldest first. One run draws the chart as the report has it. */
  runs: readonly ComparedRunBars[];
  /** With one run, each category's hover text, as the report's tooltip shows it. */
  hoverTexts?: readonly string[];
  /** A bar's color, by its value and its category's place. */
  fill: (value: number, categoryIndex: number) => string;
  /** A tick's text, given every tick of the axis (some charts pick their decimals from them). */
  formatTick: (value: number, ticks: readonly number[]) => string;
  /** The value axis's title, longest first; the first that fits the plot's height is drawn. */
  axisTitles: readonly string[];
  /** The category axis's shorter names, and whether to prefer them. */
  categoryNames?: { shortNames?: Record<string, string>; preferShort?: boolean };
  /** A title under a plain category axis, in place of fitted names: "Income decile". */
  categoryAxisTitle?: string;
  /** A line at zero across the plot. */
  zeroLine?: boolean;
  /** Whether the bars grow in, as `useChartAnimation` gives it. */
  animate?: boolean | 'auto';
  /** The chart's height; it fills its box without one. */
  height?: number;
  margin?: { top: number; right: number; bottom: number };
}

const DEFAULT_MARGIN = { top: 12, right: 20, bottom: 20 };
/** With more runs than this, only the newest run's bars have labels. */
const MOST_LABELLED_RUNS = 3;
/** The key's swatch and text. */
const KEY_SWATCH = 12;
const KEY_TEXT_GAP = 8;
const KEY_FONT_SIZE = 12;
const KEY_HEIGHT = 16;

/** A run's bars' opacity: the oldest palest, the newest solid. */
export function runOpacity(runIndex: number, runCount: number): number {
  return runCount <= 1 ? 1 : 0.25 + (0.75 * runIndex) / (runCount - 1);
}

/**
 * The key to a comparison's runs: each run's swatch, in its chart's bar
 * color at its bars' opacity, and its name. Drawn in SVG, so a chart's
 * download keeps it.
 */
export function RunVersionsKey({
  keys,
  color = colors.gray[700],
}: {
  keys: readonly string[];
  /** The bars' color; a chart of many colors keeps the default. */
  color?: string;
}) {
  return (
    <ul
      {...CHART_EXPORT_KEEP}
      aria-label="Versions"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: `${spacing.xs} ${spacing.lg}`,
        margin: 0,
        padding: 0,
        listStyle: 'none',
        flexShrink: 0,
      }}
    >
      {keys.map((key, index) => (
        <li key={key} style={{ display: 'flex' }}>
          <svg
            width={KEY_SWATCH + KEY_TEXT_GAP + 4 + Math.ceil(measureTextWidth(key, KEY_FONT_SIZE))}
            height={KEY_HEIGHT}
          >
            <rect
              y={(KEY_HEIGHT - KEY_SWATCH) / 2}
              width={KEY_SWATCH}
              height={KEY_SWATCH}
              rx={2}
              fill={color}
              fillOpacity={runOpacity(index, keys.length)}
            />
            <text
              x={KEY_SWATCH + KEY_TEXT_GAP}
              y={KEY_HEIGHT / 2}
              dominantBaseline="central"
              fontSize={KEY_FONT_SIZE}
              fontFamily={typography.fontFamily.primary}
              fill={colors.gray[500]}
            >
              {key}
            </text>
          </svg>
        </li>
      ))}
    </ul>
  );
}

/** A category's values in every run, on hover: the category, then each run's label. */
function RunComparisonTooltip({
  active,
  payload,
  runs,
}: {
  active?: boolean;
  payload?: Array<{ payload: { name: string; categoryIndex: number } }>;
  runs: readonly ComparedRunBars[];
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) {
    return null;
  }
  return (
    <div style={{ ...TOOLTIP_STYLE, maxWidth: 'min(340px, 90vw)' }}>
      <p style={{ fontWeight: typography.fontWeight.semibold, margin: 0 }}>{row.name}</p>
      <ul style={{ margin: '4px 0 0', padding: 0, listStyle: 'none' }}>
        {runs.map((run) => (
          <li key={run.key} style={{ fontSize: typography.fontSize.sm }}>
            {`${run.key}: ${run.bars[row.categoryIndex]?.label ?? ''}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The report's bar chart of changes by category, for one run or for
 * several. Given one run it draws as the report has it: a bar for each
 * category with its value, and the chart's own hover text. Given several,
 * oldest first, each category has a bar for each run, the oldest palest,
 * with a key to the runs above the plot; a bar's label shows when there are
 * three runs at most, else only on the newest run's bars, and hovering a
 * category lists every run's value.
 */
export default function RunComparisonBarChart({
  categories,
  runs,
  hoverTexts,
  fill,
  formatTick,
  axisTitles,
  categoryNames,
  categoryAxisTitle,
  zeroLine = false,
  animate = false,
  height,
  margin = DEFAULT_MARGIN,
}: RunComparisonBarChartProps) {
  const runCount = runs.length;
  const compared = runCount > 1;
  const { plotWidth, plotHeight, probe } = usePlotSize(
    height === undefined ? undefined : fixedPlotHeight(height, margin)
  );

  // The bars in the order they stand, category by category, so the labels
  // are fitted to each bar's own slot.
  const positions = categories.flatMap((_name, categoryIndex) =>
    runs.map((_run, runIndex) => ({ categoryIndex, runIndex }))
  );
  const barOf = ({ categoryIndex, runIndex }: { categoryIndex: number; runIndex: number }) =>
    runs[runIndex].bars[categoryIndex] ?? { value: 0, label: '' };
  const labelled = positions.map(
    ({ runIndex }) => runCount <= MOST_LABELLED_RUNS || runIndex === runCount - 1
  );
  const layout = getValueBarLayout(
    positions.map((position) => barOf(position).value),
    positions.map((position, index) => (labelled[index] ? barOf(position).label : '')),
    { width: plotWidth, height: plotHeight },
    undefined,
    labelled,
    runCount
  );
  /** One run's part of the layout, by category. */
  const runLayout = (
    runIndex: number
  ): Pick<ValueBarLayout, 'directions' | 'labelFontSize' | 'labelVisible'> => ({
    directions: categories.map(
      (_name, categoryIndex) => layout.directions[categoryIndex * runCount + runIndex]
    ),
    labelFontSize: layout.labelFontSize,
    labelVisible: categories.map(
      (_name, categoryIndex) => layout.labelVisible[categoryIndex * runCount + runIndex]
    ),
  });

  const data = categories.map((name, categoryIndex) => ({
    name,
    categoryIndex,
    hoverText: hoverTexts?.[categoryIndex] ?? '',
    ...Object.fromEntries(
      runs.map((run, runIndex) => [`run${runIndex}`, run.bars[categoryIndex]?.value ?? 0])
    ),
  }));

  const { domain, ticks } = layout;
  const tickFormatter = (value: number) => formatTick(value, ticks);
  const axisTitle = fitAxisTitle([...axisTitles], plotHeight);
  const yAxis = getYAxisLayout(ticks, !!axisTitle, tickFormatter);

  const chart = (
    <BarChart data={data} margin={{ ...margin, left: yAxis.marginLeft }}>
      {probe}
      <CartesianGrid strokeDasharray="3 3" vertical={false} syncWithTicks />
      {categoryAxisTitle ? (
        <XAxis dataKey="name" tick={RECHARTS_FONT_STYLE} tickLine={false}>
          <Label
            value={categoryAxisTitle}
            position="bottom"
            offset={10}
            style={RECHARTS_FONT_STYLE}
          />
        </XAxis>
      ) : (
        <XAxis dataKey="name" {...categoryAxisProps([...categories], plotWidth, categoryNames)} />
      )}
      <YAxis
        ticks={ticks}
        domain={domain}
        tickFormatter={tickFormatter}
        tick={RECHARTS_FONT_STYLE}
        tickLine={false}
        width={yAxis.yAxisWidth}
      >
        {axisTitle && (
          <Label
            value={axisTitle}
            angle={-90}
            position="center"
            dx={yAxis.labelDx}
            style={{ textAnchor: 'middle', ...RECHARTS_FONT_STYLE }}
          />
        )}
      </YAxis>
      {zeroLine && <ReferenceLine y={0} stroke={colors.gray[600]} strokeWidth={1} />}
      <Tooltip content={compared ? <RunComparisonTooltip runs={runs} /> : <ImpactTooltip />} />
      {runs.map((run, runIndex) => (
        <Bar
          key={run.key || runIndex}
          dataKey={`run${runIndex}`}
          name={run.key}
          isAnimationActive={animate}
          label={<ReportBarLabel data={[...run.bars]} layout={runLayout(runIndex)} />}
        >
          {run.bars.map((bar, categoryIndex) => (
            <Cell
              key={categoryIndex}
              fill={fill(bar.value, categoryIndex)}
              {...(compared ? { fillOpacity: runOpacity(runIndex, runCount) } : {})}
            />
          ))}
        </Bar>
      ))}
    </BarChart>
  );

  const container: ReactElement = (
    <ResponsiveContainer width="100%" height={height ?? '100%'}>
      {chart}
    </ResponsiveContainer>
  );
  if (!compared) {
    return container;
  }
  /** The color most of the newest run's bars are drawn in, for the key's swatches. */
  const keyColor = () => {
    const counts = new Map<string, number>();
    runs[runs.length - 1].bars.forEach((bar, categoryIndex) => {
      const barColor = fill(bar.value, categoryIndex);
      counts.set(barColor, (counts.get(barColor) ?? 0) + 1);
    });
    return [...counts.entries()].sort((first, second) => second[1] - first[1])[0]?.[0];
  };
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.sm,
        height: height === undefined ? '100%' : undefined,
      }}
    >
      <RunVersionsKey keys={runs.map((run) => run.key)} color={keyColor()} />
      <div style={{ flex: 1, minHeight: 0 }}>{container}</div>
    </div>
  );
}
