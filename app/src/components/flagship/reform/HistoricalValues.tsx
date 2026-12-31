import { memo, useMemo, useRef } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TOOLTIP_STYLE } from '@/components/charts';
import { CHART_COLORS } from '@/constants/chartColors';
import {
  CHART_DISPLAY_EXTENSION_DATE,
  YEARS_INTO_FUTURE_FOR_CHART,
} from '@/constants/chartConstants';
import { typography } from '@/designTokens';
import { useChartWidth, useIsMobile, useWindowHeight } from '@/hooks/useChartDimensions';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import type { CountryId } from '@/libs/countries';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import {
  shiftedDate,
  ValueIntervalCollection,
  type ValueInterval,
} from '@/types/subIngredients/valueInterval';
import {
  getNiceTicks,
  getReformPolicyLabel,
  getYAxisLayout,
  RECHARTS_FONT_STYLE,
} from '@/utils/chartUtils';
import { formatParameterValue, getRechartsTickFormatter } from '@/utils/chartValueUtils';
import { formatDate } from '@/utils/dateUtils';
import { formatValue } from '@/utils/parameterValues';

interface ParameterOverTimeChartProps {
  param: ParameterMetadata;
  baseValuesCollection: ValueIntervalCollection;
  reformValuesCollection?: ValueIntervalCollection;
  policyLabel?: string | null;
  policyId?: string | null;
  /** What the line of the values before any change is called, in the tooltip and legend. */
  baselineLabel?: string;
  /** Another policy's values, which the reform is compared with. */
  compared?: { label: string; values: ValueIntervalCollection };
}

/** Where a line takes a value, or, for the last of its points, where it stops. */
interface LinePoint {
  date: string;
  value: number;
}

interface ChartLine {
  /** The line's points, in a stretch for each run of values with no gap between them. */
  stretches: LinePoint[][];
  /** A value had no limit, which the chart leaves out. */
  hasInfinite: boolean;
}

/** The chart's left edge. */
const EARLIEST_DISPLAY_DATE = '2013-01-01';

/** The name a stretch's values go by in the chart's data. */
const stretchKey = (line: string, index: number) => `${line}-${index}`;

/** A line of more points than this has small dots, which would otherwise run together. */
const MOST_LARGE_DOTS = 40;

const dotOf = ({ stretches }: Pick<ChartLine, 'stretches'>, color: string) => ({
  fill: color,
  r: stretches.flat().length > MOST_LARGE_DOTS ? 1.5 : 3,
});

/**
 * The points a collection's line is drawn through. It stops where the values
 * do, and where one can't be drawn: one with no limit, or none, as in the
 * years current law leaves a value to a formula.
 */
export function lineStretches(collection: ValueIntervalCollection | undefined): ChartLine {
  const intervals = collection?.getIntervals() ?? [];
  const runs: ValueInterval[][] = [];
  let hasInfinite = false;
  for (const interval of intervals) {
    if (interval.value === null || !Number.isFinite(Number(interval.value))) {
      hasInfinite ||= interval.value !== null;
      continue;
    }
    const lastEnd = runs.at(-1)?.at(-1)?.endDate;
    if (lastEnd === undefined || interval.startDate > shiftedDate(lastEnd, 1)) {
      runs.push([]);
    }
    runs.at(-1)!.push(interval);
  }
  return {
    stretches: runs.map((run) => {
      const points = run.map(({ startDate, value }) => ({ date: startDate, value: Number(value) }));
      const { endDate } = run.at(-1)!;
      const lastPoint = points.at(-1)!;
      // With no end, it goes on past the chart's right edge.
      const stop = endDate < CHART_DISPLAY_EXTENSION_DATE ? endDate : CHART_DISPLAY_EXTENSION_DATE;
      return stop > lastPoint.date ? [...points, { ...lastPoint, date: stop }] : points;
    }),
    hasInfinite,
  };
}

/**
 * The x-axis's label for a tick: the year of the UTC date the tick marks, as
 * the chart stores each date at midnight UTC. (A reader's own time zone would
 * put 1 January west of UTC in the year before.)
 */
export function historicalYearLabel(timestamp: number, countryId: CountryId): string {
  return formatDate(new Date(timestamp).toISOString(), 'year-only', countryId);
}

/**
 * The value axis's label for a tick, in the parameter's unit: with a decimal
 * place where one of `ticks` needs it. A date is stored as a number such as
 * 20210401, so the axis reads its year.
 */
export function historicalValueTickLabel(
  unit: string | null | undefined,
  ticks: readonly number[] = []
) {
  if (unit === 'date') {
    return (value: number) => String(Math.floor(value / 10000));
  }
  const whole = unit !== '/1' && ticks.length > 0 && ticks.every(Number.isInteger);
  return getRechartsTickFormatter(unit || '', { decimalPlaces: whole ? 0 : 1 });
}

/** The chart's tooltip: the hovered point's date, then each line's value there. */
export function HistoricalTooltip({ active, payload, label, param }: any) {
  const countryId = useCurrentCountry();
  if (!active || !payload?.length) {
    return null;
  }
  // The day the hovered value starts, as the page's country writes dates.
  const dateStr = formatDate(new Date(label).toISOString(), 'short-month-day-year', countryId);
  return (
    <div style={TOOLTIP_STYLE}>
      <p style={{ fontWeight: typography.fontWeight.semibold, margin: 0 }}>{dateStr}</p>
      {payload.map((p: any) => (
        <p
          key={p.name}
          style={{ margin: '2px 0', fontSize: typography.fontSize.sm, color: p.stroke }}
        >
          {p.name}:{' '}
          {param?.unit === 'date'
            ? formatValue(p.value, 'date', countryId)
            : formatParameterValue(p.value, param?.unit, { decimalPlaces: 2 })}
        </p>
      ))}
    </div>
  );
}

export const ParameterOverTimeChart = memo((props: ParameterOverTimeChartProps) => {
  const {
    param,
    baseValuesCollection,
    reformValuesCollection,
    policyLabel,
    policyId,
    baselineLabel = 'Current law',
    compared,
  } = props;
  const countryId = useCurrentCountry();

  // Responsive state
  const chartContainerRef = useRef<HTMLDivElement>(null);
  useChartWidth(chartContainerRef);
  const isMobile = useIsMobile();
  const windowHeight = useWindowHeight();

  const baseline = useMemo(() => lineStretches(baseValuesCollection), [baseValuesCollection]);
  const reform = useMemo(() => lineStretches(reformValuesCollection), [reformValuesCollection]);
  const comparedValues = compared?.values;
  const comparedLine = useMemo(() => lineStretches(comparedValues), [comparedValues]);

  // Memoize axis calculations with nice ticks
  const { maxDate, yMin, yMax, yTicks } = useMemo(() => {
    try {
      // Compute display end date:
      // - Default: current year + 10
      // - If any real data point (excluding the 2099 extension) goes beyond that,
      //   extend to that point's year + 5
      const currentYear = new Date().getFullYear();
      const defaultEndYear = currentYear + YEARS_INTO_FUTURE_FOR_CHART;

      const points = [baseline, reform, comparedLine].flatMap(({ stretches }) => stretches.flat());
      const allRealDates = points
        .map(({ date }) => date)
        .filter((d) => d !== CHART_DISPLAY_EXTENSION_DATE);
      const latestRealYear =
        allRealDates.length > 0
          ? Math.max(...allRealDates.map((d) => new Date(d).getFullYear()))
          : currentYear;

      const endYear = latestRealYear > defaultEndYear ? latestRealYear + 5 : defaultEndYear;
      const maxDate = `${endYear}-12-31`;

      const numericYValues = points.map(({ value }) => value);
      let minY = Math.min(...numericYValues);
      let maxY = Math.max(...numericYValues);

      // Ensure 0 is always visible
      minY = Math.min(minY, 0);

      // For percentages, also ensure 100% is always visible
      if (param.unit === '/1') {
        maxY = Math.max(maxY, 1);
      }

      // Add 10% headroom above the max value
      const range = maxY - minY;
      if (range > 0) {
        maxY += range * 0.1;
      }

      if (minY === maxY) {
        return { maxDate, yMin: 0, yMax: 1, yTicks: [0, 1] };
      }

      const ticks = getNiceTicks([minY, maxY]);

      return {
        maxDate,
        yMin: ticks[0],
        yMax: ticks[ticks.length - 1],
        yTicks: ticks,
      };
    } catch (error) {
      console.error('ParameterOverTimeChart: Error calculating axis formats', error);
      return { maxDate: '2036-12-31', yMin: 0, yMax: 1, yTicks: [0, 1] };
    }
  }, [baseline, reform, comparedLine, param.unit]);

  // Memoize reform label
  const reformLabel = useMemo(() => {
    return getReformPolicyLabel(policyLabel, policyId ? parseInt(policyId, 10) : null);
  }, [policyLabel, policyId]);

  // Check if any infinite values were filtered
  const hasInfiniteValues = baseline.hasInfinite || reform.hasInfinite || comparedLine.hasInfinite;

  const hasReform = reform.stretches.length > 0;

  // Memoize chart data transformation (dates stored as timestamps for proper time scaling)
  // The 2099 extension point is kept in the data so the stepAfter line extends beyond
  // the visible domain — the domain clamp hides it from view
  const displayStartTs = new Date(EARLIEST_DISPLAY_DATE).getTime();

  const chartData = useMemo(() => {
    const pointsByTime = new Map<number, Record<string, number>>();
    const addPoint = (time: number, key: string, value: number) =>
      pointsByTime.set(time, { ...pointsByTime.get(time), date: time, [key]: value });
    const drawn = Object.entries({ baseline, reform, compared: comparedLine }).flatMap(
      ([line, { stretches }]) =>
        stretches.map((points, index) => ({ key: stretchKey(line, index), points }))
    );
    drawn.forEach(({ key, points }) =>
      points.forEach(({ date, value }) => addPoint(new Date(date).getTime(), key, value))
    );

    // If all data points are before the display start (e.g. year 0 or 1),
    // the chart would appear empty. Find the value in effect at the display
    // start date and insert a synthetic point so the line begins at the left edge.
    const extensionTs = new Date(CHART_DISPLAY_EXTENSION_DATE).getTime();
    const hasVisiblePoint = [...pointsByTime.keys()].some(
      (time) => time >= displayStartTs && time !== extensionTs
    );
    if (!hasVisiblePoint) {
      drawn.forEach(({ key, points }) => {
        const inEffect = points.filter(({ date }) => date < EARLIEST_DISPLAY_DATE).at(-1);
        if (inEffect && points.at(-1)!.date > EARLIEST_DISPLAY_DATE) {
          addPoint(displayStartTs, key, inEffect.value);
        }
      });
    }

    const data = [...pointsByTime.values()].sort((a, b) => a.date - b.date);
    return data;
  }, [baseline, reform, comparedLine, displayStartTs]);

  /** The lines in the order they are drawn: current law's over the others. */
  const drawnLines = [
    {
      line: 'reform',
      name: reformLabel,
      stretches: reform.stretches,
      color: CHART_COLORS.REFORM_LINE,
      dashes: '5 5',
    },
    {
      line: 'compared',
      name: compared?.label,
      stretches: comparedLine.stretches,
      color: CHART_COLORS.COMPARED_LINE,
      dashes: '2 2',
    },
    {
      line: 'baseline',
      name: baselineLabel,
      stretches: baseline.stretches,
      color: hasReform ? CHART_COLORS.BASE_LINE_WITH_REFORM : CHART_COLORS.BASE_LINE_ALONE,
      dashes: undefined,
    },
  ];

  // Memoize tick formatter
  const yTickFormatter = useMemo(
    () => historicalValueTickLabel(param.unit, yTicks),
    [param.unit, yTicks]
  );

  // Generate x-axis ticks at years divisible by 5 (or 10 if range > 40 years)
  const xTicks = useMemo(() => {
    const startYear = new Date(EARLIEST_DISPLAY_DATE).getFullYear();
    const endYear = new Date(maxDate).getFullYear();
    const range = endYear - startYear;
    const interval = range > 40 ? 10 : 5;

    const ticks: number[] = [];
    // Start from the first year divisible by interval at or after startYear
    const firstTick = Math.ceil(startYear / interval) * interval;
    for (let year = firstTick; year <= endYear; year += interval) {
      ticks.push(new Date(`${year}-01-01`).getTime());
    }
    return ticks;
  }, [maxDate]);

  // Early return if no valid data
  // A stretch that ended before the chart's left edge shows nothing.
  const hasVisibleLine = [baseline, reform, comparedLine].some(({ stretches }) =>
    stretches.some((points) => points.at(-1)!.date >= EARLIEST_DISPLAY_DATE)
  );
  if (!hasVisibleLine) {
    return (
      <div ref={chartContainerRef}>
        <p className="tw:text-gray-500 tw:text-center tw:py-xl">No data available to display</p>
      </div>
    );
  }

  return (
    <div ref={chartContainerRef}>
      <ResponsiveContainer width="100%" height={isMobile ? windowHeight * 0.5 : 400}>
        <LineChart
          data={chartData}
          margin={{
            top: isMobile ? 40 : 20,
            right: isMobile ? 50 : 40,
            bottom: isMobile ? 30 : 50,
            left: isMobile ? 10 : 5,
          }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis
            dataKey="date"
            type="number"
            scale="time"
            allowDataOverflow
            tick={RECHARTS_FONT_STYLE}
            ticks={xTicks}
            tickFormatter={(timestamp: number) => historicalYearLabel(timestamp, countryId)}
            domain={[new Date(EARLIEST_DISPLAY_DATE).getTime(), new Date(maxDate).getTime()]}
          />
          <YAxis
            tick={RECHARTS_FONT_STYLE}
            tickFormatter={yTickFormatter}
            domain={[yMin, yMax]}
            ticks={yTicks}
            // Its longest label fits: an indexed amount grows to six figures.
            width={Math.max(60, getYAxisLayout(yTicks, false, yTickFormatter).yAxisWidth)}
          />
          <ReferenceLine y={0} stroke="#9CA3AF" strokeWidth={1} />
          <Tooltip content={<HistoricalTooltip param={param} />} />
          <Legend verticalAlign="top" />
          {drawnLines.map(({ line, name, stretches, color, dashes }) =>
            stretches.map((_points, index) => (
              <Line
                key={stretchKey(line, index)}
                type="stepAfter"
                dataKey={stretchKey(line, index)}
                name={name}
                stroke={color}
                strokeDasharray={dashes}
                dot={dotOf({ stretches }, color)}
                connectNulls
              />
            ))
          )}
        </LineChart>
      </ResponsiveContainer>
      {hasInfiniteValues && (
        <p className="tw:text-sm tw:text-gray-600 tw:italic tw:mt-xs">
          Note: Charts do not currently display parameters with values of positive or negative
          infinity.
        </p>
      )}
    </div>
  );
});
