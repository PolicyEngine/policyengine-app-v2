import { useSelector } from 'react-redux';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { ChartContainer } from '@/components/ChartContainer';
import { ChartWatermark } from '@/components/charts';
import ChartExplanation from '@/components/flagship/report/ChartExplanation';
import { tickDecimals } from '@/components/flagship/report/charts/barLayout';
import {
  getDecileAverageCsvRows,
  type DecileBreakdown,
} from '@/components/flagship/report/charts/distributionalChartUtils';
import { NO_RELATIVE_CHANGE_LABEL } from '@/components/flagship/report/charts/relativeChange';
import RunComparisonBarChart, {
  type ComparedRun,
} from '@/components/flagship/report/charts/RunComparisonBarChart';
import { Stack, Text } from '@/components/ui';
import { useMobileChartLayout } from '@/contexts/ColumnWidthContext';
import { colors } from '@/designTokens/colors';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useViewportSize } from '@/hooks/useViewportSize';
import { tooltipText } from '@/libs/flagship/tooltipText';
import type { RootState } from '@/store';
import { absoluteChangeMessage } from '@/utils/chartMessages';
import { getClampedChartHeight } from '@/utils/chartUtils';
import { formatCurrency, ordinal, precision } from '@/utils/formatters';
import { regionName } from '@/utils/impactChartUtils';

/** Margins around the plot; value labels stay inside it, so the top needs little. */
const CHART_MARGIN = { top: 12, right: 20, bottom: 30 };

interface Props {
  output: SocietyWideReportOutput;
  /** The report's runs to compare, oldest first: two or more draw a bar for each run. */
  comparedRuns?: readonly ComparedRun[];
  chartHeight?: number;
  title?: string;
  fillHeight?: boolean;
  compact?: boolean;
  /** Households ranked by wealth rather than income: the UK's wealth deciles. */
  breakdown?: DecileBreakdown;
}

export default function DistributionalImpactIncomeAverageSubPage({
  output,
  comparedRuns,
  chartHeight: chartHeightProp,
  title,
  fillHeight = false,
  compact = false,
  breakdown = 'income',
}: Props) {
  const mobile = useMobileChartLayout();
  const countryId = useCurrentCountry();
  const metadata = useSelector((state: RootState) => state.metadata);
  const { height: viewportHeight } = useViewportSize();
  const chartHeight = chartHeightProp ?? getClampedChartHeight(viewportHeight, mobile);

  // Extract data - object with keys "1", "2", ..., "10"
  const wealth = breakdown === 'wealth';
  const decileValuesOf = (runOutput: SocietyWideReportOutput): Record<string, number> =>
    (wealth ? runOutput.wealth_decile?.average : runOutput.decile.average) ?? {};
  const decileAverage = decileValuesOf(output);

  // Convert to arrays for plotting
  const xArray = Object.keys(decileAverage);
  const yArray = Object.values(decileAverage);
  // One precision for every run drawn, so their labels read alike.
  const precisionValues =
    comparedRuns && comparedRuns.length > 1
      ? comparedRuns.flatMap((run) => Object.values(decileValuesOf(run.output)))
      : yArray;

  // Calculate precision for value display
  let yvaluePrecision = precision(precisionValues, 1);
  if (yvaluePrecision > 0) {
    yvaluePrecision = Math.max(2, yvaluePrecision);
  }

  // Formatter for currency display
  const formatCur = (y: number) =>
    formatCurrency(y, countryId, {
      minimumFractionDigits: yvaluePrecision,
      maximumFractionDigits: yvaluePrecision,
    });

  // Generate hover message
  const hoverMessage = (x: string, y: number) =>
    absoluteChangeMessage(
      'This reform',
      `the income of households in the ${ordinal(Number(x))}${wealth ? ' wealth' : ''} decile`,
      y,
      0,
      formatCur
    );

  // Generate chart title
  const getChartTitle = () => {
    if (!Number.isFinite(output.budget.budgetary_impact) || !(output.budget.households > 0)) {
      return 'Average change in household net income by decile';
    }
    const averageChange = -output.budget.budgetary_impact / output.budget.households;
    const term1 = 'the net income of households';
    const term2 = formatCurrency(Math.abs(averageChange), countryId, {
      maximumFractionDigits: 0,
    });
    const signTerm = averageChange > 0 ? 'increase' : 'decrease';

    const region = regionName(metadata);
    const regionPhrase = region ? ` in ${region}` : '';

    if (averageChange === 0) {
      return `This reform would have no effect on ${term1}${regionPhrase} on average`;
    }
    return `This reform would ${signTerm} ${term1} by ${term2}${regionPhrase} on average`;
  };

  /** A bar's label. */
  const barLabel = (value: number) => formatCur(value);

  // Transform data for Recharts
  const chartData = xArray.map((x, i) => ({
    name: x,
    value: yArray[i],
    label: barLabel(yArray[i]),
    hoverText: tooltipText(hoverMessage(x, yArray[i])),
  }));

  // Compared runs draw side by side; otherwise this run's bars, as above.
  const compared = comparedRuns && comparedRuns.length > 1 ? comparedRuns : null;
  const chartRuns = compared
    ? compared.map((run) => {
        const byDecile = decileValuesOf(run.output);
        return {
          key: run.key,
          bars: xArray.map((decile) => {
            const value = byDecile[decile];
            return Number.isFinite(value)
              ? { value, label: barLabel(value) }
              : { value: 0, label: NO_RELATIVE_CHANGE_LABEL };
          }),
        };
      })
    : [{ key: '', bars: chartData }];
  // "-$5", as the bar labels write it, not "$-5".
  const formatTick = (value: number, ticks: readonly number[]) => {
    const tickDigits = tickDecimals([...ticks]);
    return formatCurrency(value, countryId, {
      minimumFractionDigits: tickDigits,
      maximumFractionDigits: tickDigits,
    });
  };
  const axisTitles = compact
    ? ['Income change', 'Change']
    : ['Absolute change in household income', 'Income change', 'Change'];

  // Description text
  const description = wealth ? (
    <Text size="sm" c="dimmed">
      PolicyEngine reports net income as the income a household takes home in a year, after taxes
      and transfers. Wealth deciles contain an equal number of people (ranked by wealth).
    </Text>
  ) : (
    <Text size="sm" c="dimmed">
      PolicyEngine sorts households into ten equally-populated groups according to their baseline{' '}
      {countryId === 'uk' ? 'equivalised' : 'equivalized'} household net income.
    </Text>
  );

  const barChart = (height?: number) => (
    <RunComparisonBarChart
      categories={chartData.map((d) => d.name)}
      runs={chartRuns}
      hoverTexts={chartData.map((d) => d.hoverText)}
      formatTick={formatTick}
      axisTitles={axisTitles}
      fill={(value) => (value < 0 ? colors.gray[600] : colors.primary[500])}
      categoryAxisTitle={wealth ? 'Wealth decile' : 'Income decile'}
      zeroLine
      margin={CHART_MARGIN}
      height={height}
    />
  );

  if (fillHeight) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div style={{ flex: 1, minHeight: 0 }}>{barChart()}</div>
        <div style={{ flexShrink: 0 }}>
          <ChartWatermark />
          <ChartExplanation compact={compact}>{description}</ChartExplanation>
        </div>
      </div>
    );
  }

  return (
    <ChartContainer
      title={title ?? getChartTitle()}
      downloadFilename={`distributional-impact-${breakdown}-average.svg`}
      csvFilename={`distributional-impact-${breakdown}-average.csv`}
      csvData={getDecileAverageCsvRows(output, breakdown)}
    >
      <Stack gap="sm">
        {barChart(chartHeight)}
        <ChartWatermark />
        {description}
      </Stack>
    </ChartContainer>
  );
}
