import { useSelector } from 'react-redux';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { ChartContainer } from '@/components/ChartContainer';
import { ChartWatermark } from '@/components/charts';
import ChartExplanation from '@/components/flagship/report/ChartExplanation';
import { tickDecimals } from '@/components/flagship/report/charts/barLayout';
import {
  getPovertyByGenderCsvRows,
  povertyChanges as povertyChangesOf,
} from '@/components/flagship/report/charts/povertyChartUtils';
import {
  rateChangeMessage,
  rateChangeTitle,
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
import { formatPercent } from '@/utils/formatters';
import { regionName } from '@/utils/impactChartUtils';

/** Margins around the plot; value labels stay inside it, so the top needs little. */
const CHART_MARGIN = { top: 12, right: 20, bottom: 20 };

interface Props {
  output: SocietyWideReportOutput;
  /** The report's runs to compare, oldest first: two or more draw a bar for each run. */
  comparedRuns?: readonly ComparedRun[];
  chartHeight?: number;
  fillHeight?: boolean;
  compact?: boolean;
}

export default function DeepPovertyImpactByGenderSubPage({
  output,
  comparedRuns,
  chartHeight: chartHeightProp,
  fillHeight = false,
  compact = false,
}: Props) {
  const mobile = useMobileChartLayout();
  const isAnimationActive = useChartAnimation();
  const countryId = useCurrentCountry();
  const metadata = useSelector((state: RootState) => state.metadata);
  const { height: viewportHeight } = useViewportSize();
  const chartHeight = chartHeightProp ?? getClampedChartHeight(viewportHeight, mobile);

  // Extract data
  const genderImpact = output.poverty_by_gender?.deep_poverty || {
    male: { baseline: 0, reform: 0 },
    female: { baseline: 0, reform: 0 },
  };
  const allImpact = output.poverty.deep_poverty;

  const povertyLabels = ['Male', 'Female', 'All'];
  const labelToKey: Record<string, 'male' | 'female' | 'all'> = {
    Male: 'male',
    Female: 'female',
    All: 'all',
  };
  const rateOf = (label: string) => {
    const key = labelToKey[label];
    return key === 'all' ? allImpact.all : genderImpact[key];
  };
  // Each group's change; none for a group with no one in deep poverty before.
  const povertyChanges = povertyLabels.map((label) => {
    const { baseline, reform } = rateOf(label);
    return relativeChange(reform, baseline);
  });

  const formatPer = (n: number) =>
    formatPercent(n, countryId, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });

  // Generate hover message
  const hoverMessage = (x: string) => {
    const genderMap: Record<string, string> = { male: 'men', female: 'women' };
    const obj = `the percentage of ${
      x === 'All' ? 'people' : genderMap[x.toLowerCase()]
    } in deep poverty`;
    const { baseline, reform } = rateOf(x);
    return rateChangeMessage(obj, baseline, reform, countryId, formatPer);
  };

  // Generate chart title
  const getChartTitle = () => {
    const region = regionName(metadata);
    const { baseline, reform } = allImpact.all;
    return rateChangeTitle(
      'the deep poverty rate',
      baseline,
      reform,
      countryId,
      region ? ` in ${region}` : ''
    );
  };

  // Recharts data
  const chartData = povertyLabels.map((label, i) => ({
    name: label,
    ...relativeBar(povertyChanges[i], formatPer),
    hoverText: tooltipText(hoverMessage(label)),
  }));

  // Compared runs draw side by side; otherwise this run's bars, as above.
  const compared = comparedRuns && comparedRuns.length > 1 ? comparedRuns : null;
  const chartRuns = compared
    ? compared.map((run) => {
        const changes = povertyChangesOf(run.output, 'deep_poverty', 'by-gender');
        return {
          key: run.key,
          bars: chartData.map(({ name }) =>
            relativeBar(changes.find((group) => group.name === name)?.change ?? null, formatPer)
          ),
        };
      })
    : [{ key: '', bars: chartData }];
  // Enough decimals that a 0.25% step does not read as 0.3%.
  const formatTick = (value: number, ticks: readonly number[]) =>
    `${(value * 100).toFixed(Math.max(1, tickDecimals(ticks.map((tick) => tick * 100))))}%`;
  const axisTitles = compact
    ? ['Deep poverty change (%)', 'Change (%)']
    : ['Relative change in deep poverty rate', 'Deep poverty change (%)', 'Change (%)'];

  // Description text
  const povertyMeasure =
    countryId === 'uk'
      ? 'absolute poverty before housing costs'
      : 'the Supplemental Poverty Measure';
  const unitTerm = countryId === 'uk' ? 'resource units' : 'households';
  const description = `PolicyEngine reports the impact to ${povertyMeasure}. The deep poverty rate is the population share in ${unitTerm} with net income (after taxes and transfers) below half their poverty threshold.`;

  const barChart = (height?: number) => (
    <RunComparisonBarChart
      categories={chartData.map((d) => d.name)}
      runs={chartRuns}
      hoverTexts={chartData.map((d) => d.hoverText)}
      formatTick={formatTick}
      axisTitles={axisTitles}
      fill={(value) => (value < 0 ? colors.primary[500] : colors.gray[600])}
      zeroLine
      animate={isAnimationActive}
      margin={CHART_MARGIN}
      height={height}
    />
  );

  const descriptionText = (
    <Text size="sm" c="dimmed">
      {description}
    </Text>
  );

  if (fillHeight) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div style={{ flex: 1, minHeight: 0 }}>{barChart()}</div>
        <div style={{ flexShrink: 0 }}>
          <ChartWatermark />
          <ChartExplanation compact={compact}>{descriptionText}</ChartExplanation>
        </div>
      </div>
    );
  }

  return (
    <ChartContainer
      title={getChartTitle()}
      downloadFilename="deep-poverty-impact-by-gender.svg"
      csvFilename="deep-poverty-impact-by-gender.csv"
      csvData={getPovertyByGenderCsvRows(output, 'deep_poverty')}
    >
      <Stack gap="sm">
        {barChart(chartHeight)}
        <ChartWatermark />
        {descriptionText}
      </Stack>
    </ChartContainer>
  );
}
