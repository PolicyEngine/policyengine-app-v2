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
import { ValueIntervalCollection } from '@/types/subIngredients/valueInterval';
import { extendForDisplay, filterInfiniteValues } from '@/utils/chartDateUtils';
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

/** A line's points: each date a value starts, and the value. */
interface LinePoints {
  dates: string[];
  values: any[];
  /** A value was infinite, which the chart leaves out. */
  hasInfinite: boolean;
}

/** A line of more points than this has small dots, which would otherwise run together. */
const MOST_LARGE_DOTS = 40;

const dotOf = ({ dates }: LinePoints, color: string) => ({
  fill: color,
  r: dates.length > MOST_LARGE_DOTS ? 1.5 : 3,
});

/** The points a collection's line is drawn through; none where it can't be drawn. */
function linePoints(collection: ValueIntervalCollection | undefined): LinePoints {
  const dates = collection?.getAllStartDates() ?? [];
  const values = collection?.getAllValues() ?? [];
  const { filteredDates, filteredValues } = filterInfiniteValues(dates, values);
  // An indexed value has one past that date already.
  if (filteredDates.every((date) => date < CHART_DISPLAY_EXTENSION_DATE)) {
    extendForDisplay(filteredDates, filteredValues);
  }
  return {
    dates: filteredDates,
    values: filteredValues,
    hasInfinite: filteredValues.length < values.length,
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

  const baseline = useMemo(() => linePoints(baseValuesCollection), [baseValuesCollection]);
  const reform = useMemo(() => linePoints(reformValuesCollection), [reformValuesCollection]);
  const comparedValues = compared?.values;
  const comparedLine = useMemo(() => linePoints(comparedValues), [comparedValues]);

  // Memoize axis calculations with nice ticks
  const { maxDate, yMin, yMax, yTicks } = useMemo(() => {
    try {
      // Compute display end date:
      // - Default: current year + 10
      // - If any real data point (excluding the 2099 extension) goes beyond that,
      //   extend to that point's year + 5
      const currentYear = new Date().getFullYear();
      const defaultEndYear = currentYear + YEARS_INTO_FUTURE_FOR_CHART;

      const allRealDates = [baseline, reform, comparedLine]
        .flatMap(({ dates }) => dates)
        .filter((d) => d !== CHART_DISPLAY_EXTENSION_DATE);
      const latestRealYear =
        allRealDates.length > 0
          ? Math.max(...allRealDates.map((d) => new Date(d).getFullYear()))
          : currentYear;

      const endYear = latestRealYear > defaultEndYear ? latestRealYear + 5 : defaultEndYear;
      const maxDate = `${endYear}-12-31`;

      const yaxisValues = [baseline, reform, comparedLine].flatMap(({ values }) => values);

      const numericYValues = yaxisValues.map((v) => Number(v)).filter((v) => !isNaN(v));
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

  const hasReform = reform.dates.length > 0;

  const EARLIEST_DISPLAY_DATE = '2013-01-01';

  // Memoize chart data transformation (dates stored as timestamps for proper time scaling)
  // The 2099 extension point is kept in the data so the stepAfter line extends beyond
  // the visible domain — the domain clamp hides it from view
  const displayStartTs = new Date(EARLIEST_DISPLAY_DATE).getTime();

  const chartData = useMemo(() => {
    const pointsByTime = new Map<number, Record<string, any>>();
    const addLine = (key: string, { dates, values }: LinePoints) =>
      dates.forEach((date, index) => {
        const time = new Date(date).getTime();
        pointsByTime.set(time, { ...pointsByTime.get(time), date: time, [key]: +values[index] });
      });
    addLine('baseline', baseline);
    addLine('reform', reform);
    addLine('compared', comparedLine);
    const data = [...pointsByTime.values()].sort((a, b) => a.date - b.date);

    // If all data points are before the display start (e.g. year 0 or 1),
    // the chart would appear empty. Find the value in effect at the display
    // start date and insert a synthetic point so the line begins at the left edge.
    const hasVisiblePoint = data.some(
      (d) => d.date >= displayStartTs && d.date !== new Date(CHART_DISPLAY_EXTENSION_DATE).getTime()
    );
    if (!hasVisiblePoint && data.length > 0) {
      // Find the latest point before the display start (the value in effect)
      const priorPoints = data.filter((d) => d.date < displayStartTs);
      if (priorPoints.length > 0) {
        data.push({ ...priorPoints[priorPoints.length - 1], date: displayStartTs });
        data.sort((a, b) => a.date - b.date);
      }
    }

    return data;
  }, [baseline, reform, comparedLine, displayStartTs]);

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
  if (baseline.dates.length === 0) {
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
          {hasReform && (
            <Line
              type="stepAfter"
              dataKey="reform"
              name={reformLabel}
              stroke={CHART_COLORS.REFORM_LINE}
              strokeDasharray="5 5"
              dot={dotOf(reform, CHART_COLORS.REFORM_LINE)}
              connectNulls
            />
          )}
          {compared && comparedLine.dates.length > 0 && (
            <Line
              type="stepAfter"
              dataKey="compared"
              name={compared.label}
              stroke={CHART_COLORS.COMPARED_LINE}
              strokeDasharray="2 2"
              dot={dotOf(comparedLine, CHART_COLORS.COMPARED_LINE)}
              connectNulls
            />
          )}
          <Line
            type="stepAfter"
            dataKey="baseline"
            name={baselineLabel}
            stroke={hasReform ? CHART_COLORS.BASE_LINE_WITH_REFORM : CHART_COLORS.BASE_LINE_ALONE}
            dot={dotOf(
              baseline,
              hasReform ? CHART_COLORS.BASE_LINE_WITH_REFORM : CHART_COLORS.BASE_LINE_ALONE
            )}
            connectNulls
          />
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
