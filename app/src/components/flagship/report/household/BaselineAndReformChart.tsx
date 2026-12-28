import { useMemo, useState, type ReactNode } from 'react';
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
import { TOOLTIP_STYLE } from '@/components/charts';
import HouseholdChartBody, {
  HOUSEHOLD_CHART_BOTTOM,
  InPlaceOfChart,
} from '@/components/flagship/report/household/HouseholdChartBody';
import ReportChartCard from '@/components/flagship/report/ReportChartCard';
import { SegmentedControl } from '@/components/ui';
import { useSharedChart } from '@/contexts/SharedChartContext';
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
  buildHouseholdVariationEarningsAxis,
  getHouseholdVariationIndexForEarnings,
  getHouseholdVariationMaxEarnings,
  valueAtOwnEarnings,
} from '@/utils/householdVariationAxes';
import { capitalizeFirst } from '@/utils/parameterLabels';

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
  /** Chooses the variable charted, before the view switch. */
  variablePicker?: ReactNode;
  /** What the card shows where its chart would be, while there is no chart to draw. */
  inPlaceOfChart?: ReactNode;
}

type ViewMode = 'both' | 'absolute' | 'relative';

const VIEW_MODE_OPTIONS = [
  { value: 'both', label: 'Both' },
  { value: 'absolute', label: 'Absolute' },
  { value: 'relative', label: 'Relative' },
];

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
  variablePicker,
  inPlaceOfChart,
}: Props) {
  // The link of this chart opens it in the view that was shared.
  const [, linkedViewMode] = useSharedChart('household_result', 'earnings-variation').positions;
  const [viewMode, setViewMode] = useState((linkedViewMode as ViewMode | undefined) ?? 'both');
  const isAnimationActive = useChartAnimation();
  const countryId = useCurrentCountry();
  const metadata = useSelector((state: RootState) => state.metadata);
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

    const maxEarnings = getHouseholdVariationMaxEarnings(currentEarnings);
    const xValues = buildHouseholdVariationEarningsAxis(maxEarnings);
    const currentIndex = getHouseholdVariationIndexForEarnings(currentEarnings, maxEarnings);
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
  }, [baseline, baselineVariation, metadata, reformVariation, variableName, year]);

  if (!variable) {
    return <div role="alert">Variable not found</div>;
  }

  const card = {
    title: 'Varying earnings',
    fullWidth: true,
    contentHeight: 'alone',
    share: {
      card: 'household_result',
      positions: ['earnings-variation', viewMode, variableName],
    },
    controls: (
      <>
        {variablePicker}
        <SegmentedControl
          animated
          value={viewMode}
          onValueChange={(value) => setViewMode(value as ViewMode)}
          size="xs"
          options={VIEW_MODE_OPTIONS}
        />
      </>
    ),
  } as const;

  // The card stays, with its menu, so the reader can pick another variable.
  if (inPlaceOfChart || !chartSeries) {
    return (
      <ReportChartCard {...card}>
        <InPlaceOfChart>{inPlaceOfChart}</InPlaceOfChart>
      </ReportChartCard>
    );
  }

  const symbol = currencySymbol(countryId);
  const variableLabel = capitalizeFirst(variable.label);
  const formatValue = (value: number) => formatChartValueForVariable(value, variable, countryId);
  const bothYAxis = getYAxisLayout(chartSeries.bothYTicks, true, formatValue);
  const absoluteYAxis = getYAxisLayout(chartSeries.absDiffTicks, true, formatValue);
  const relativeYAxis = getYAxisLayout(
    chartSeries.relDiffTicks,
    true,
    (value: number) => `${(value * 100).toFixed(1)}%`
  );
  const bothChartMargin = {
    top: 20,
    right: 20,
    bottom: HOUSEHOLD_CHART_BOTTOM,
    left: bothYAxis.marginLeft,
  };
  const absoluteChartMargin = {
    top: 20,
    right: 20,
    bottom: HOUSEHOLD_CHART_BOTTOM,
    left: absoluteYAxis.marginLeft,
  };
  const relativeChartMargin = {
    top: 20,
    right: 20,
    bottom: HOUSEHOLD_CHART_BOTTOM,
    left: relativeYAxis.marginLeft,
  };

  const renderChart = () => {
    if (viewMode === 'both') {
      return (
        <ResponsiveContainer width="100%" height="100%">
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
                value={variableLabel}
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
        <ResponsiveContainer width="100%" height="100%">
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
      <ResponsiveContainer width="100%" height="100%">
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
    <ReportChartCard
      {...card}
      downloadFilename={`varying-earnings-${variableName}.svg`}
      csvFilename={`varying-earnings-${variableName}.csv`}
      csvData={[
        ['Employment income', 'Baseline', 'Reform', 'Absolute change', 'Relative change'],
        ...chartSeries.chartData.map((point) => [
          point.earnings,
          point.baseline,
          point.reform,
          point.absoluteDiff,
          // A change from nothing has no relative size, which the chart draws as none.
          point.baseline === 0 ? null : point.relativeDiff,
        ]),
      ]}
    >
      <HouseholdChartBody key={viewMode}>{renderChart()}</HouseholdChartBody>
    </ReportChartCard>
  );
}
