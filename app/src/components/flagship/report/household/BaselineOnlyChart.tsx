import { useMemo, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import {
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
  variableName: string;
  year: string;
  /** The legend above the plot on the right, in the ticks' size, and the axis title closer (the v3 report). */
  tidyChart?: boolean;
  /** Chooses the variable charted. */
  variablePicker?: ReactNode;
  /** What the card shows where its chart would be, while there is no chart to draw. */
  inPlaceOfChart?: ReactNode;
}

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

/**
 * Chart showing baseline values across earnings range
 * Single line with marker at current earnings position
 */
export default function BaselineOnlyChart({
  baseline,
  baselineVariation,
  focusPersonName,
  variableName,
  year,
  tidyChart = false,
  variablePicker,
  inPlaceOfChart,
}: Props) {
  const countryId = useCurrentCountry();
  const isAnimationActive = useChartAnimation();
  const metadata = useSelector((state: RootState) => state.metadata);
  const variable = metadata.variables[variableName];

  const chartSeries = useMemo(() => {
    const yValues = getValueFromHousehold(variableName, year, null, baselineVariation, metadata);

    if (!Array.isArray(yValues)) {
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
    const chartData = xValues.map((earnings, index) => ({
      earnings,
      value: yValues[index],
    }));
    const currentValue =
      valueAtOwnEarnings(variableName, year, baseline, yValues, currentIndex, metadata) ?? 0;
    const yNumValues = chartData.map((datum) => datum.value);

    return {
      chartData,
      currentEarnings,
      currentValue,
      maxEarnings,
      xTicks: getNiceTicks([0, maxEarnings]),
      yTicks: getNiceTicks([Math.min(...yNumValues), Math.max(...yNumValues)]),
    };
  }, [baseline, baselineVariation, metadata, variableName, year]);

  if (!variable) {
    return <div role="alert">Variable not found</div>;
  }

  const card = {
    title: 'Varying earnings',
    fullWidth: true,
    contentHeight: 'alone',
    share: { card: 'household_result', positions: ['earnings-variation', 'both', variableName] },
    controls: variablePicker,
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
  const yAxis = getYAxisLayout(chartSeries.yTicks, true, formatValue);
  const chartMargin = {
    top: 20,
    right: 20,
    bottom: HOUSEHOLD_CHART_BOTTOM,
    left: yAxis.marginLeft,
  };

  return (
    <ReportChartCard
      {...card}
      downloadFilename={`varying-earnings-${variableName}.svg`}
      csvFilename={`varying-earnings-${variableName}.csv`}
      csvData={[
        ['Employment income', 'Baseline'],
        ...chartSeries.chartData.map((point) => [point.earnings, point.value]),
      ]}
    >
      <HouseholdChartBody>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartSeries.chartData} margin={chartMargin}>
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
              ticks={chartSeries.yTicks}
              domain={[chartSeries.yTicks[0], chartSeries.yTicks[chartSeries.yTicks.length - 1]]}
              tick={RECHARTS_FONT_STYLE}
              tickFormatter={(value: number) => formatValue(value)}
              width={yAxis.yAxisWidth}
            >
              <Label
                value={variableLabel}
                angle={-90}
                position="center"
                dx={householdChartLabelDx(yAxis.labelDx, tidyChart)}
                style={{ textAnchor: 'middle', ...RECHARTS_FONT_STYLE }}
              />
            </YAxis>
            <Tooltip content={<EarningsTooltip symbol={symbol} formatValue={formatValue} />} />
            <Legend {...householdChartLegendProps(tidyChart)} />
            <Line
              isAnimationActive={isAnimationActive}
              type="monotone"
              dataKey="value"
              name="Baseline"
              stroke={colors.primary[500]}
              strokeWidth={2}
              dot={false}
            />
            <ReferenceDot
              x={chartSeries.currentEarnings}
              y={chartSeries.currentValue}
              r={5}
              fill={colors.primary[500]}
              stroke={colors.background.primary}
              strokeWidth={2}
              ifOverflow="visible"
            />
          </LineChart>
        </ResponsiveContainer>
      </HouseholdChartBody>
    </ReportChartCard>
  );
}
