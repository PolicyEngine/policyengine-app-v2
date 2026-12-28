import { useContext, useId, useMemo, type ReactNode } from 'react';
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
import { PolicyAdapter } from '@/adapters/PolicyAdapter';
import { ChartWatermark, TOOLTIP_STYLE } from '@/components/charts';
import HouseholdVariationError from '@/components/household/HouseholdVariationError';
import SPMMethodologyFootnote from '@/components/household/SPMMethodologyFootnote';
import { Group, RadioGroup, RadioGroupItem, Spinner, Stack, Text } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, typography } from '@/designTokens';
import { useChartAnimation } from '@/hooks/useChartAnimation';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useHouseholdVariation } from '@/hooks/useHouseholdVariation';
import { useReportYear } from '@/hooks/useReportYear';
import type { RootState } from '@/store';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { Policy } from '@/types/ingredients/Policy';
import type { Simulation } from '@/types/ingredients/Simulation';
import type { UserPolicy } from '@/types/ingredients/UserPolicy';
import {
  getNiceTicks,
  getYAxisLayout,
  householdChartLabelDx,
  householdChartLegendProps,
  RECHARTS_FONT_STYLE,
} from '@/utils/chartUtils';
import { currencySymbol } from '@/utils/formatters';
import { getHeadOfHouseholdPersonName } from '@/utils/householdHead';
import { getValueFromHousehold } from '@/utils/householdValues';
import { variationChartEarnings, type EarningsAxis } from '@/utils/householdVariationAxes';
import { useHouseholdResultSwitch, type HouseholdResultSwitches } from './householdResultSwitches';
import { useHouseholdChartHeight } from './useHouseholdChartHeight';

interface Props {
  baseline: HouseholdCalculationOutput;
  reform: HouseholdCalculationOutput | null;
  simulations: Simulation[];
  policies?: Policy[];
  userPolicies?: UserPolicy[];
  households?: HouseholdCalculationOutput[];
  baselineVariation?: HouseholdCalculationOutput | null;
  reformVariation?: HouseholdCalculationOutput | null;
  /** What shows while the variation calculates; a spinner and a line by default. */
  renderLoading?: () => ReactNode;
  /** Leave out the SPM methodology footnote under the chart; shown by default. */
  hideSpmFootnote?: boolean;
  /** Name the country's currency in the explainer ("next pound" in the UK); "dollar" by default. */
  currencyAwareText?: boolean;
  /**
   * Tidy the chart (the v3 report): the legend above the plot on the right,
   * in the ticks' size, the axis title closer, and the rate axis fitted to
   * the rates shown (0% always in view). The v2 report keeps -200% to 200%.
   */
  tidyChart?: boolean;
  /** The earnings that a stored calculation varied; the app's own axis without one. */
  earningsAxis?: EarningsAxis | null;
}

type ViewMode = HouseholdResultSwitches['taxRatesChart'];

/**
 * Rate ticks that fit the rates shown, with a little room above and below,
 * and 0% always in view. The rates are already clipped to -200% to 200%.
 */
export function fittedRateTicks(rows: { baseline: number; reform?: number }[]): number[] {
  const rates = rows.flatMap((row) =>
    row.reform === undefined ? [row.baseline] : [row.baseline, row.reform]
  );
  const low = Math.min(0, ...rates);
  const high = Math.max(0, ...rates);
  const pad = (high - low || 1) * 0.05;
  // Rates all at 0% still get an axis above it.
  const top = high > 0 || low === 0 ? high + pad : 0;
  return getNiceTicks([low < 0 ? low - pad : 0, top]);
}

/**
 * The line above the chart. It says "dollar" unless the caller opts in
 * to the country's currency, which names the pound for the UK.
 */
export function marginalTaxRateExplainer(countryId: string, currencyAware = false): string {
  const unit = currencyAware && countryId === 'uk' ? 'pound' : 'dollar';
  return `Marginal tax rates show the percentage of the next ${unit} earned that goes to taxes. Values are clipped to the range -200% to +200% for display purposes.`;
}
function MTRTooltip({ active, payload, label, symbol }: any) {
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
 * Marginal Tax Rates page
 * Shows MTR across earnings range with special Y-axis clipping to -200% to +200%
 * Hardcoded to marginal_tax_rate variable (no selector)
 */
export default function MarginalTaxRatesSubPage({
  baseline,
  reform,
  simulations,
  policies,
  userPolicies: _userPolicies,
  households: _households,
  baselineVariation: providedBaselineVariation = null,
  reformVariation: providedReformVariation = null,
  renderLoading,
  hideSpmFootnote = false,
  currencyAwareText = false,
  tidyChart = false,
  earningsAxis,
}: Props) {
  const [viewMode, setViewMode] = useHouseholdResultSwitch('taxRatesChart', 'both');
  const { look } = useContext(ReportLookContext);
  // A published page can have two of these charts, each with its own buttons.
  const id = useId();
  const countryId = useCurrentCountry();
  const reportYear = useReportYear();
  const normalizedReportYear = reportYear ?? '';
  const metadata = useSelector((state: RootState) => state.metadata);
  const chartHeight = useHouseholdChartHeight();
  const isAnimationActive = useChartAnimation();
  const baselineFocusPersonName = useMemo(
    () => getHeadOfHouseholdPersonName(baseline, normalizedReportYear),
    [baseline, normalizedReportYear]
  );
  const reformFocusPersonName = useMemo(
    () => (reform ? getHeadOfHouseholdPersonName(reform, normalizedReportYear) : null),
    [normalizedReportYear, reform]
  );

  const baselinePolicy = policies?.find((p) => p.id === simulations[0]?.policyId);
  const reformPolicy = simulations[1] && policies?.find((p) => p.id === simulations[1].policyId);
  const baselinePolicyData = useMemo(
    () =>
      baselinePolicy
        ? PolicyAdapter.toCreationPayload(baselinePolicy, metadata.parameters).data
        : {},
    [baselinePolicy, metadata.parameters]
  );
  const reformPolicyData = useMemo(
    () =>
      reformPolicy ? PolicyAdapter.toCreationPayload(reformPolicy, metadata.parameters).data : {},
    [reformPolicy, metadata.parameters]
  );
  const shouldFetchInternally = !providedBaselineVariation;

  const {
    data: baselineVariation,
    isLoading: baselineLoading,
    error: baselineError,
  } = useHouseholdVariation({
    householdId: simulations[0]?.populationId || 'baseline',
    policyId: simulations[0]?.policyId || 'baseline-policy',
    policyData: baselinePolicyData,
    year: normalizedReportYear,
    countryId,
    personName: baselineFocusPersonName,
    enabled:
      shouldFetchInternally && !!reportYear && !!simulations[0]?.populationId && !!baselinePolicy,
  });

  const {
    data: reformVariation,
    isLoading: reformLoading,
    error: reformError,
  } = useHouseholdVariation({
    householdId: simulations[1]?.populationId || 'reform',
    policyId: simulations[1]?.policyId || 'reform-policy',
    policyData: reformPolicyData,
    year: normalizedReportYear,
    countryId,
    personName: reformFocusPersonName ?? baselineFocusPersonName,
    enabled:
      shouldFetchInternally &&
      !!reportYear &&
      !!reform &&
      !!simulations[1]?.populationId &&
      !!reformPolicy,
  });

  const resolvedBaselineVariation = providedBaselineVariation ?? baselineVariation ?? null;
  const resolvedReformVariation = providedReformVariation ?? reformVariation ?? null;
  const chartSeries = useMemo(() => {
    if (
      !reportYear ||
      !resolvedBaselineVariation?.householdData?.people ||
      (reform && resolvedReformVariation && !resolvedReformVariation.householdData?.people)
    ) {
      return null;
    }

    const clipMTR = (values: number[]) => values.map((value) => Math.max(-2, Math.min(2, value)));
    const resolvedFocusPersonName =
      baselineFocusPersonName ??
      getHeadOfHouseholdPersonName(resolvedBaselineVariation, normalizedReportYear);
    const baselineMTR = getValueFromHousehold(
      'marginal_tax_rate',
      normalizedReportYear,
      resolvedFocusPersonName,
      resolvedBaselineVariation,
      metadata
    );
    const reformMTR =
      reform && resolvedReformVariation
        ? getValueFromHousehold(
            'marginal_tax_rate',
            normalizedReportYear,
            resolvedFocusPersonName,
            resolvedReformVariation,
            metadata
          )
        : null;

    if (!Array.isArray(baselineMTR)) {
      return null;
    }

    const baselineMTRClipped = clipMTR(baselineMTR);
    const reformMTRClipped = Array.isArray(reformMTR) ? clipMTR(reformMTR) : null;
    const currentEarnings = getValueFromHousehold(
      'employment_income',
      normalizedReportYear,
      resolvedFocusPersonName,
      baseline,
      metadata
    ) as number;
    const exactCurrentBaselineMTR = getValueFromHousehold(
      'marginal_tax_rate',
      normalizedReportYear,
      resolvedFocusPersonName,
      baseline,
      metadata
    );
    const exactCurrentReformMTR =
      reform && resolvedReformVariation
        ? getValueFromHousehold(
            'marginal_tax_rate',
            normalizedReportYear,
            resolvedFocusPersonName,
            reform,
            metadata
          )
        : null;
    const { maxEarnings, xValues, currentIndex } = variationChartEarnings(
      currentEarnings,
      earningsAxis
    );
    const mtrDifference = reformMTRClipped
      ? baselineMTRClipped.map((baseValue, index) => reformMTRClipped[index] - baseValue)
      : null;
    const chartData = xValues.map((earnings, index) => ({
      earnings,
      baseline: baselineMTRClipped[index],
      ...(reformMTRClipped && { reform: reformMTRClipped[index] }),
      ...(mtrDifference && { difference: mtrDifference[index] }),
    }));
    const diffValues = mtrDifference ? mtrDifference.filter((value) => value !== undefined) : [0];

    return {
      chartData,
      currentEarnings,
      currentBaselineMTR:
        typeof exactCurrentBaselineMTR === 'number'
          ? Math.max(-2, Math.min(2, exactCurrentBaselineMTR))
          : (baselineMTRClipped[currentIndex] ?? 0),
      currentReformMTR:
        typeof exactCurrentReformMTR === 'number'
          ? Math.max(-2, Math.min(2, exactCurrentReformMTR))
          : reformMTRClipped && reformMTRClipped[currentIndex] !== undefined
            ? reformMTRClipped[currentIndex]
            : null,
      diffTicks: getNiceTicks([Math.min(0, ...diffValues), Math.max(0, ...diffValues)]),
      maxEarnings,
      mtrDifference,
      mtrTicks: tidyChart ? fittedRateTicks(chartData) : getNiceTicks([-2, 2]),
      reformMTRClipped,
      xTicks: getNiceTicks([0, maxEarnings]),
    };
  }, [
    baseline,
    earningsAxis,
    metadata,
    normalizedReportYear,
    reform,
    reportYear,
    resolvedBaselineVariation,
    resolvedReformVariation,
    tidyChart,
  ]);

  const isLoading = shouldFetchInternally && (baselineLoading || (reform && reformLoading));

  if (!reportYear) {
    return (
      <Stack gap="md" role="alert">
        <Text c="red">Error: Report year not available</Text>
      </Stack>
    );
  }

  if (baselineError) {
    return <HouseholdVariationError error={baselineError} simulationRole="baseline" />;
  }

  if (reform && reformError) {
    return <HouseholdVariationError error={reformError} simulationRole="reform" />;
  }

  if (isLoading) {
    if (renderLoading) {
      return <>{renderLoading()}</>;
    }
    return (
      <Group className="tw:gap-sm tw:items-center">
        <Spinner size="sm" />
        <Text className="tw:text-sm">Loading marginal tax rates...</Text>
      </Group>
    );
  }

  if (!resolvedBaselineVariation || !resolvedBaselineVariation.householdData?.people) {
    return (
      <Stack gap="md" role="alert">
        <Text c="red">No baseline variation data available</Text>
      </Stack>
    );
  }

  if (reform && resolvedReformVariation && !resolvedReformVariation.householdData?.people) {
    return (
      <Stack gap="md" role="alert">
        <Text c="red">Invalid reform variation data</Text>
      </Stack>
    );
  }

  if (!chartSeries) {
    return (
      <Stack gap="md" role="alert">
        <Text c="red">No marginal tax rate data available</Text>
      </Stack>
    );
  }

  const symbol = currencySymbol(countryId);
  const formatMTR = (value: number) => `${(value * 100).toFixed(1)}%`;
  const formatMTRTick = (value: number) => `${(value * 100).toFixed(0)}%`;
  const mtrYAxis = getYAxisLayout(chartSeries.mtrTicks, true, formatMTRTick);
  const diffYAxis = getYAxisLayout(chartSeries.diffTicks, true, formatMTR);
  const bothChartMargin = { top: 20, right: 20, bottom: 80, left: mtrYAxis.marginLeft };
  const diffChartMargin = { top: 20, right: 20, bottom: 80, left: diffYAxis.marginLeft };

  const renderChart = () => {
    if (!reform || !chartSeries.reformMTRClipped || viewMode === 'both') {
      const baselineStroke =
        reform && chartSeries.reformMTRClipped ? colors.gray[600] : colors.primary[500];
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
              domain={
                tidyChart
                  ? [chartSeries.mtrTicks[0], chartSeries.mtrTicks[chartSeries.mtrTicks.length - 1]]
                  : [-2, 2]
              }
              ticks={chartSeries.mtrTicks}
              tick={RECHARTS_FONT_STYLE}
              tickFormatter={formatMTRTick}
              width={mtrYAxis.yAxisWidth}
            >
              <Label
                value="Marginal tax rate"
                angle={-90}
                position="center"
                dx={householdChartLabelDx(mtrYAxis.labelDx, tidyChart)}
                style={{ textAnchor: 'middle', ...RECHARTS_FONT_STYLE }}
              />
            </YAxis>
            <Tooltip content={<MTRTooltip symbol={symbol} />} />
            <Legend {...householdChartLegendProps(tidyChart)} />
            <Line
              isAnimationActive={isAnimationActive}
              type="monotone"
              dataKey="baseline"
              name="Baseline"
              stroke={baselineStroke}
              strokeWidth={2}
              dot={false}
            />
            {reform && chartSeries.reformMTRClipped && (
              <Line
                isAnimationActive={isAnimationActive}
                type="monotone"
                dataKey="reform"
                name="Reform"
                stroke={colors.primary[500]}
                strokeWidth={2}
                dot={false}
              />
            )}
            <ReferenceDot
              x={chartSeries.currentEarnings}
              y={chartSeries.currentBaselineMTR}
              r={5}
              fill={baselineStroke}
              stroke={colors.background.primary}
              strokeWidth={2}
              ifOverflow="visible"
            />
            {reform && chartSeries.currentReformMTR !== null && (
              <ReferenceDot
                x={chartSeries.currentEarnings}
                y={chartSeries.currentReformMTR}
                r={5}
                fill={colors.primary[500]}
                stroke={colors.background.primary}
                strokeWidth={2}
                ifOverflow="visible"
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      );
    }

    if (!chartSeries.mtrDifference) {
      return null;
    }

    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <AreaChart data={chartSeries.chartData} margin={diffChartMargin}>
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
            ticks={chartSeries.diffTicks}
            domain={[
              chartSeries.diffTicks[0],
              chartSeries.diffTicks[chartSeries.diffTicks.length - 1],
            ]}
            tick={RECHARTS_FONT_STYLE}
            tickFormatter={formatMTR}
            width={diffYAxis.yAxisWidth}
          >
            <Label
              value="Change in marginal tax rate"
              angle={-90}
              position="center"
              dx={householdChartLabelDx(diffYAxis.labelDx, tidyChart)}
              style={{ textAnchor: 'middle', ...RECHARTS_FONT_STYLE }}
            />
          </YAxis>
          <Tooltip content={<MTRTooltip symbol={symbol} />} />
          <Area
            isAnimationActive={isAnimationActive}
            type="monotone"
            dataKey="difference"
            name="MTR difference"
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
    <Stack gap="lg">
      {look !== 'picture' && (
        <Text size="sm" c="dimmed">
          {marginalTaxRateExplainer(countryId, currencyAwareText)}
        </Text>
      )}

      {reform && look !== 'picture' && (
        <RadioGroup value={viewMode} onValueChange={(value) => setViewMode(value as ViewMode)}>
          <div className="tw:flex tw:gap-md tw:items-center">
            <div className="tw:flex tw:items-center tw:gap-xs">
              <RadioGroupItem value="both" id={`${id}-both`} />
              <label htmlFor={`${id}-both`}>Baseline and reform</label>
            </div>
            <div className="tw:flex tw:items-center tw:gap-xs">
              <RadioGroupItem value="difference" id={`${id}-difference`} />
              <label htmlFor={`${id}-difference`}>Difference</label>
            </div>
          </div>
        </RadioGroup>
      )}

      <div style={{ width: '100%', position: 'relative' }}>
        {renderChart()}
        <ChartWatermark />
      </div>
      {!hideSpmFootnote && (
        <SPMMethodologyFootnote
          output={[resolvedBaselineVariation, reform ? resolvedReformVariation : null]}
          context="variation"
        />
      )}
    </Stack>
  );
}
