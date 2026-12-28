import { useContext, useId, useMemo } from 'react';
import { useSelector } from 'react-redux';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Label,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartWatermark, TOOLTIP_STYLE } from '@/components/charts';
import { RadioGroup, RadioGroupItem, Stack } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, typography } from '@/designTokens';
import { useChartAnimation } from '@/hooks/useChartAnimation';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import type { RootState } from '@/store';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import {
  getNiceTicks,
  getYAxisLayout,
  householdChartLabelDx,
  householdChartLegendProps,
  RECHARTS_FONT_STYLE,
} from '@/utils/chartUtils';
import { formatChartValueForVariable } from '@/utils/chartValueFormatting';
import { currencySymbol } from '@/utils/formatters';
import { getHeadOfHouseholdPersonName } from '@/utils/householdHead';
import { getValueFromHousehold } from '@/utils/householdValues';
import {
  valueAtOwnEarnings,
  variationChartEarnings,
  type EarningsAxis,
} from '@/utils/householdVariationAxes';
import { useHouseholdResultSwitch, type HouseholdResultSwitches } from './householdResultSwitches';
import { useHouseholdChartHeight } from './useHouseholdChartHeight';

interface Props {
  baseline: HouseholdCalculationOutput;
  baselineVariation: HouseholdCalculationOutput;
  focusPersonName?: string | null;
  reform: HouseholdCalculationOutput;
  reformVariation: HouseholdCalculationOutput;
  variableName: string;
  year: string;
  /** The legend above the plot on the right, in the ticks' size, and the axis title closer (the v3 report). */
  tidyChart?: boolean;
  /** The earnings that a stored calculation varied; the app's own axis without one. */
  earningsAxis?: EarningsAxis | null;
}

type ViewMode = HouseholdResultSwitches['earningsChart'];
function EarningsTooltip({ active, payload, label, formatValue, symbol }: any) {
  if (!active || !payload?.length) {
    return null;
  }
  return (
    <div style={TOOLTIP_STYLE}>
      <p style={{ fontWeight: typography.fontWeight.semibold, margin: 0 }}>
        Earnings: {symbol}
        {Number(label).toLocaleString()}
      </p>
      {payload.map((p: any) => (
        <p
          key={p.name}
          style={{ margin: '2px 0', fontSize: typography.fontSize.sm, color: p.stroke }}
        >
          {p.name}: {formatValue(Number(p.value))}
        </p>
      ))}
    </div>
  );
}

function PercentTooltip({ active, payload, label, symbol }: any) {
  if (!active || !payload?.length) {
    return null;
  }
  return (
    <div style={TOOLTIP_STYLE}>
      <p style={{ fontWeight: typography.fontWeight.semibold, margin: 0 }}>
        Earnings: {symbol}
        {Number(label).toLocaleString()}
      </p>
      {payload.map((p: any) => (
        <p
          key={p.name}
          style={{ margin: '2px 0', fontSize: typography.fontSize.sm, color: p.stroke }}
        >
          {p.name}: {(Number(p.value) * 100).toFixed(1)}%
        </p>
      ))}
    </div>
  );
}

/**
 * Chart showing baseline vs reform with 3 view modes:
 * 1. Both lines side-by-side
 * 2. Absolute difference (reform - baseline)
 * 3. Relative difference ((reform - baseline) / baseline)
 */
export default function BaselineAndReformChart({
  baseline,
  baselineVariation,
  focusPersonName,
  reform,
  reformVariation,
  variableName,
  year,
  tidyChart = false,
  earningsAxis,
}: Props) {
  const [viewMode, setViewMode] = useHouseholdResultSwitch('earningsChart', 'both');
  const { look } = useContext(ReportLookContext);
  // A published page can have two of these charts, each with its own buttons.
  const id = useId();
  const countryId = useCurrentCountry();
  const metadata = useSelector((state: RootState) => state.metadata);
  const chartHeight = useHouseholdChartHeight();
  const isAnimationActive = useChartAnimation();
  const variable = metadata.variables[variableName];

  const chartSeries = useMemo(() => {
    const baselineYValues = getValueFromHousehold(
      variableName,
      year,
      null,
      baselineVariation,
      metadata
    );
    const reformYValues = getValueFromHousehold(
      variableName,
      year,
      null,
      reformVariation,
      metadata
    );

    if (!Array.isArray(baselineYValues) || !Array.isArray(reformYValues)) {
      return null;
    }

    const resolvedFocusPersonName = focusPersonName ?? getHeadOfHouseholdPersonName(baseline, year);
    const currentEarnings = getValueFromHousehold(
      'employment_income',
      year,
      resolvedFocusPersonName,
      baseline,
      metadata
    ) as number;

    const { maxEarnings, xValues, currentIndex } = variationChartEarnings(
      currentEarnings,
      earningsAxis
    );
    const absoluteDiff = baselineYValues.map(
      (baseValue, index) => reformYValues[index] - baseValue
    );
    const relativeDiff = baselineYValues.map((baseValue, index) =>
      baseValue !== 0 ? (reformYValues[index] - baseValue) / Math.abs(baseValue) : 0
    );
    const chartData = xValues.map((earnings, index) => ({
      earnings,
      baseline: baselineYValues[index],
      reform: reformYValues[index],
      absoluteDiff: absoluteDiff[index],
      relativeDiff: relativeDiff[index],
    }));
    const allBothValues = [...baselineYValues, ...reformYValues];

    return {
      absoluteDiff,
      absDiffTicks: getNiceTicks([Math.min(...absoluteDiff), Math.max(...absoluteDiff)]),
      baselineYValues,
      bothYTicks: getNiceTicks([Math.min(...allBothValues), Math.max(...allBothValues)]),
      chartData,
      currentBaselineValue: valueAtOwnEarnings(
        variableName,
        year,
        baseline,
        baselineYValues,
        currentIndex,
        metadata
      ),
      currentEarnings,
      currentReformValue: valueAtOwnEarnings(
        variableName,
        year,
        reform,
        reformYValues,
        currentIndex,
        metadata
      ),
      maxEarnings,
      relDiffTicks: getNiceTicks([Math.min(...relativeDiff), Math.max(...relativeDiff)]),
      reformYValues,
      relativeDiff,
      xTicks: getNiceTicks([0, maxEarnings]),
    };
  }, [baseline, baselineVariation, earningsAxis, metadata, reformVariation, variableName, year]);

  if (!variable) {
    return <div role="alert">Variable not found</div>;
  }

  if (!chartSeries) {
    return <div role="alert">No variation data available</div>;
  }

  const symbol = currencySymbol(countryId);
  const formatValue = (value: number) => formatChartValueForVariable(value, variable, countryId);
  const bothYAxis = getYAxisLayout(chartSeries.bothYTicks, true, formatValue);
  const absoluteYAxis = getYAxisLayout(chartSeries.absDiffTicks, true, formatValue);
  const relativeYAxis = getYAxisLayout(
    chartSeries.relDiffTicks,
    true,
    (value: number) => `${(value * 100).toFixed(1)}%`
  );
  const bothChartMargin = { top: 20, right: 20, bottom: 80, left: bothYAxis.marginLeft };
  const absoluteChartMargin = {
    top: 20,
    right: 20,
    bottom: 80,
    left: absoluteYAxis.marginLeft,
  };
  const relativeChartMargin = {
    top: 20,
    right: 20,
    bottom: 80,
    left: relativeYAxis.marginLeft,
  };

  const renderChart = () => {
    if (viewMode === 'both') {
      return (
        <ResponsiveContainer width="100%" height={chartHeight}>
          <LineChart data={chartSeries.chartData} margin={bothChartMargin}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="earnings"
              type="number"
              domain={[0, chartSeries.maxEarnings]}
              ticks={chartSeries.xTicks}
              tick={RECHARTS_FONT_STYLE}
              tickFormatter={(v: number) => `${symbol}${v.toLocaleString()}`}
            >
              <Label
                value="Employment income"
                position="bottom"
                offset={20}
                style={RECHARTS_FONT_STYLE}
              />
            </XAxis>
            <YAxis
              ticks={chartSeries.bothYTicks}
              domain={[
                chartSeries.bothYTicks[0],
                chartSeries.bothYTicks[chartSeries.bothYTicks.length - 1],
              ]}
              tick={RECHARTS_FONT_STYLE}
              tickFormatter={(value: number) => formatValue(value)}
              width={bothYAxis.yAxisWidth}
            >
              <Label
                value={variable.label}
                angle={-90}
                position="center"
                dx={householdChartLabelDx(bothYAxis.labelDx, tidyChart)}
                style={{ textAnchor: 'middle', ...RECHARTS_FONT_STYLE }}
              />
            </YAxis>
            <Tooltip content={<EarningsTooltip symbol={symbol} formatValue={formatValue} />} />
            <Legend {...householdChartLegendProps(tidyChart)} />
            <Line
              isAnimationActive={isAnimationActive}
              type="monotone"
              dataKey="baseline"
              name="Baseline"
              stroke={colors.gray[600]}
              strokeWidth={2}
              dot={false}
            />
            <Line
              isAnimationActive={isAnimationActive}
              type="monotone"
              dataKey="reform"
              name="Reform"
              stroke={colors.primary[500]}
              strokeWidth={2}
              dot={false}
            />
            <ReferenceDot
              x={chartSeries.currentEarnings}
              y={chartSeries.currentBaselineValue}
              r={5}
              fill={colors.gray[600]}
              stroke={colors.background.primary}
              strokeWidth={2}
              ifOverflow="visible"
            />
            <ReferenceDot
              x={chartSeries.currentEarnings}
              y={chartSeries.currentReformValue}
              r={5}
              fill={colors.primary[500]}
              stroke={colors.background.primary}
              strokeWidth={2}
              ifOverflow="visible"
            />
          </LineChart>
        </ResponsiveContainer>
      );
    }

    if (viewMode === 'absolute') {
      return (
        <ResponsiveContainer width="100%" height={chartHeight}>
          <AreaChart data={chartSeries.chartData} margin={absoluteChartMargin}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="earnings"
              type="number"
              domain={[0, chartSeries.maxEarnings]}
              ticks={chartSeries.xTicks}
              tick={RECHARTS_FONT_STYLE}
              tickFormatter={(v: number) => `${symbol}${v.toLocaleString()}`}
            >
              <Label
                value="Employment income"
                position="bottom"
                offset={20}
                style={RECHARTS_FONT_STYLE}
              />
            </XAxis>
            <YAxis
              ticks={chartSeries.absDiffTicks}
              domain={[
                chartSeries.absDiffTicks[0],
                chartSeries.absDiffTicks[chartSeries.absDiffTicks.length - 1],
              ]}
              tick={RECHARTS_FONT_STYLE}
              tickFormatter={(value: number) => formatValue(value)}
              width={absoluteYAxis.yAxisWidth}
            >
              <Label
                value={`Change in ${variable.label}`}
                angle={-90}
                position="center"
                dx={householdChartLabelDx(absoluteYAxis.labelDx, tidyChart)}
                style={{ textAnchor: 'middle', ...RECHARTS_FONT_STYLE }}
              />
            </YAxis>
            <Tooltip content={<EarningsTooltip symbol={symbol} formatValue={formatValue} />} />
            <Area
              isAnimationActive={isAnimationActive}
              type="monotone"
              dataKey="absoluteDiff"
              name="Absolute change"
              stroke={colors.primary[500]}
              fill={colors.primary[500]}
              fillOpacity={0.6}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      );
    }

    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <AreaChart data={chartSeries.chartData} margin={relativeChartMargin}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis
            dataKey="earnings"
            type="number"
            domain={[0, chartSeries.maxEarnings]}
            ticks={chartSeries.xTicks}
            tick={RECHARTS_FONT_STYLE}
            tickFormatter={(v: number) => `${symbol}${v.toLocaleString()}`}
          >
            <Label
              value="Employment income"
              position="bottom"
              offset={20}
              style={RECHARTS_FONT_STYLE}
            />
          </XAxis>
          <YAxis
            ticks={chartSeries.relDiffTicks}
            domain={[
              chartSeries.relDiffTicks[0],
              chartSeries.relDiffTicks[chartSeries.relDiffTicks.length - 1],
            ]}
            tick={RECHARTS_FONT_STYLE}
            tickFormatter={(v: number) => `${(v * 100).toFixed(1)}%`}
            width={relativeYAxis.yAxisWidth}
          >
            <Label
              value={`% change in ${variable.label}`}
              angle={-90}
              position="center"
              dx={householdChartLabelDx(relativeYAxis.labelDx, tidyChart)}
              style={{ textAnchor: 'middle', ...RECHARTS_FONT_STYLE }}
            />
          </YAxis>
          <Tooltip content={<PercentTooltip symbol={symbol} />} />
          <Area
            isAnimationActive={isAnimationActive}
            type="monotone"
            dataKey="relativeDiff"
            name="Relative change"
            stroke={colors.primary[500]}
            fill={colors.primary[500]}
            fillOpacity={0.6}
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    );
  };

  return (
    <Stack gap="md">
      {look !== 'picture' && (
        <RadioGroup value={viewMode} onValueChange={(value) => setViewMode(value as ViewMode)}>
          <div className="tw:flex tw:gap-md tw:items-center">
            <div className="tw:flex tw:items-center tw:gap-xs">
              <RadioGroupItem value="both" id={`${id}-both`} />
              <label htmlFor={`${id}-both`}>Baseline and reform</label>
            </div>
            <div className="tw:flex tw:items-center tw:gap-xs">
              <RadioGroupItem value="absolute" id={`${id}-absolute`} />
              <label htmlFor={`${id}-absolute`}>Absolute change</label>
            </div>
            <div className="tw:flex tw:items-center tw:gap-xs">
              <RadioGroupItem value="relative" id={`${id}-relative`} />
              <label htmlFor={`${id}-relative`}>Relative change</label>
            </div>
          </div>
        </RadioGroup>
      )}

      <div style={{ width: '100%', position: 'relative' }}>
        {renderChart()}
        <ChartWatermark />
      </div>
    </Stack>
  );
}
