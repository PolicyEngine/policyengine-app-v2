import { useSelector } from 'react-redux';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { ChartContainer } from '@/components/ChartContainer';
import { ChartWatermark } from '@/components/charts';
import ChartExplanation from '@/components/flagship/report/ChartExplanation';
import { tickDecimals } from '@/components/flagship/report/charts/barLayout';
import {
  getInequalityCsvRows,
  inequalityChanges,
} from '@/components/flagship/report/charts/inequalityChartUtils';
import {
  rateChangeMessage,
  relativeBar,
  relativeChange,
} from '@/components/flagship/report/charts/relativeChange';
import RunComparisonBarChart, {
  type ComparedRun,
} from '@/components/flagship/report/charts/RunComparisonBarChart';
import { Stack, Text } from '@/components/ui';
import { useMobileChartLayout } from '@/contexts/ColumnWidthContext';
import { colors } from '@/designTokens/colors';
import { useChartAnimation } from '@/hooks/useChartAnimation';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useViewportSize } from '@/hooks/useViewportSize';
import { tooltipText } from '@/libs/flagship/tooltipText';
import type { RootState } from '@/store';
import { getClampedChartHeight } from '@/utils/chartUtils';
import { formatPercent, precision } from '@/utils/formatters';
import { regionName } from '@/utils/impactChartUtils';

/** Margins around the plot; value labels stay inside it, so the top needs little. */
const CHART_MARGIN = { top: 12, right: 20, bottom: 20 };
/** The measures' names where the full ones do not fit under their bars. */
const SHORT_NAMES: Record<string, string> = {
  'Gini index': 'Gini',
  'Top 10% share': 'Top 10%',
  'Top 1% share': 'Top 1%',
};

interface Props {
  output: SocietyWideReportOutput;
  /** The report's runs to compare, oldest first: two or more draw a bar for each run. */
  comparedRuns?: readonly ComparedRun[];
  chartHeight?: number;
  fillHeight?: boolean;
  compact?: boolean;
  trimAxisZeros?: boolean;
}

export default function InequalityImpactSubPage({
  output,
  comparedRuns,
  chartHeight: chartHeightProp,
  fillHeight = false,
  compact = false,
  trimAxisZeros = false,
}: Props) {
  const mobile = useMobileChartLayout();
  const isAnimationActive = useChartAnimation();
  const countryId = useCurrentCountry();
  const metadata = useSelector((state: RootState) => state.metadata);
  const { height: viewportHeight } = useViewportSize();
  const chartHeight = chartHeightProp ?? getClampedChartHeight(viewportHeight, mobile);

  // Extract data
  const giniImpact = output.inequality.gini;
  const top10Impact = output.inequality.top_10_pct_share;
  const top1Impact = output.inequality.top_1_pct_share;

  const labels = ['Gini index', 'Top 10% share', 'Top 1% share'];
  // Each measure's change; none for a measure that is zero before.
  const metricChanges = [giniImpact, top10Impact, top1Impact].map(({ baseline, reform }) =>
    relativeChange(reform, baseline)
  );

  // Calculate precision for display
  // One precision for every run drawn, so their labels read alike.
  const precisionChanges =
    comparedRuns && comparedRuns.length > 1
      ? comparedRuns.flatMap((run) => inequalityChanges(run.output).map(({ change }) => change))
      : metricChanges;
  const yvaluePrecision = Math.max(
    1,
    precision(
      precisionChanges.filter((change): change is number => change !== null),
      100
    )
  );

  const formatPer = (n: number) =>
    formatPercent(n, countryId, {
      minimumFractionDigits: yvaluePrecision,
    });

  // Generate hover message
  const hoverMessage = (x: string) => {
    let obj: string;
    let baseline: number;
    let reform: number;
    let formatter: (n: number) => string;

    if (x === 'Gini index') {
      obj = 'the Gini index of net income';
      baseline = giniImpact.baseline;
      reform = giniImpact.reform;
      formatter = (n) => n.toFixed(3);
    } else if (x === 'Top 10% share') {
      obj = 'the share of total net income held by people in the top 10% of households';
      baseline = top10Impact.baseline;
      reform = top10Impact.reform;
      formatter = formatPer;
    } else {
      obj = 'the share of total net income held by people in the top 1% of households';
      baseline = top1Impact.baseline;
      reform = top1Impact.reform;
      formatter = formatPer;
    }

    return rateChangeMessage(obj, baseline, reform, countryId, formatter);
  };

  // Generate chart title
  const getChartTitle = () => {
    const signTerm = metricChanges.every((change) => change !== null && change > 0)
      ? 'increase'
      : metricChanges.every((change) => change !== null && change < 0)
        ? 'decrease'
        : 'have an ambiguous effect on';
    const region = regionName(metadata);
    const regionPhrase = region ? ` in ${region}` : '';
    return `This reform would ${signTerm} income inequality${regionPhrase}`;
  };

  // Recharts data
  const chartData = labels.map((label, i) => ({
    name: label,
    ...relativeBar(metricChanges[i], formatPer),
    hoverText: tooltipText(hoverMessage(label)),
  }));

  // Compared runs draw side by side; otherwise this run's bars, as above.
  const compared = comparedRuns && comparedRuns.length > 1 ? comparedRuns : null;
  const chartRuns = compared
    ? compared.map((run) => ({
        key: run.key,
        bars: inequalityChanges(run.output).map(({ change }) => relativeBar(change, formatPer)),
      }))
    : [{ key: '', bars: chartData }];
  // Enough decimals to write every tick exactly.
  const formatTick = (value: number, ticks: readonly number[]) => {
    const rounded = (value * 100).toFixed(tickDecimals(ticks.map((tick) => tick * 100)));
    return `${trimAxisZeros ? Number(rounded) : rounded}%`;
  };
  const axisTitles = ['Relative change', 'Change (%)'];

  const barChart = (height?: number) => (
    <RunComparisonBarChart
      categories={chartData.map((d) => d.name)}
      runs={chartRuns}
      hoverTexts={chartData.map((d) => d.hoverText)}
      formatTick={formatTick}
      axisTitles={axisTitles}
      fill={(value) => (value < 0 ? colors.primary[500] : colors.gray[600])}
      categoryNames={{ shortNames: SHORT_NAMES }}
      animate={isAnimationActive}
      margin={CHART_MARGIN}
      height={height}
    />
  );

  const inequalityDescription = (
    <Text size="sm" c="dimmed">
      PolicyEngine reports income inequality based on the distribution of net income after taxes and
      transfers.
    </Text>
  );

  if (fillHeight) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div style={{ flex: 1, minHeight: 0 }}>{barChart()}</div>
        <div style={{ flexShrink: 0 }}>
          <ChartWatermark />
          <ChartExplanation compact={compact}>{inequalityDescription}</ChartExplanation>
        </div>
      </div>
    );
  }

  return (
    <ChartContainer
      title={getChartTitle()}
      downloadFilename="inequality-impact.svg"
      csvFilename="inequality-impact.csv"
      csvData={getInequalityCsvRows(output)}
    >
      <Stack gap="sm">
        {barChart(chartHeight)}
        <ChartWatermark />
        {inequalityDescription}
      </Stack>
    </ChartContainer>
  );
}
