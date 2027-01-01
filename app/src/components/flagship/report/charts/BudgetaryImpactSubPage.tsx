import { useSelector } from 'react-redux';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { ChartContainer } from '@/components/ChartContainer';
import {
  ChartWatermark,
  computeWaterfallData,
  type WaterfallDatum,
  type WaterfallItem,
} from '@/components/charts';
import {
  formatUnitAmount,
  MINUS,
  pickCurrencyUnit,
  tickDecimals,
} from '@/components/flagship/report/charts/barLayout';
import {
  budgetCategories,
  BudgetWaterfallTooltip,
  formatBillions,
  getBudgetChartTitle,
  getBudgetCsvRows,
  getBudgetFillColor,
} from '@/components/flagship/report/charts/budgetChartUtils';
import ReportWaterfallChart from '@/components/flagship/report/charts/ReportWaterfallChart';
import RunComparisonBarChart, {
  type ComparedRun,
} from '@/components/flagship/report/charts/RunComparisonBarChart';
import { useMobileChartLayout } from '@/contexts/ColumnWidthContext';
import { colors } from '@/designTokens/colors';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useViewportSize } from '@/hooks/useViewportSize';
import type { CountryId } from '@/libs/countries';
import { tooltipText } from '@/libs/flagship/tooltipText';
import type { RootState } from '@/store';
import { absoluteChangeMessage } from '@/utils/chartMessages';
import { getClampedChartHeight } from '@/utils/chartUtils';
import { currencySymbol, formatCurrencyAbbr } from '@/utils/formatters';

interface Props {
  output: SocietyWideReportOutput;
  /** The report's runs to compare, oldest first: two or more draw a bar for each run. */
  comparedRuns?: readonly ComparedRun[];
  chartHeight?: number;
  fillHeight?: boolean;
}

/** The bars' names where the full ones do not fit under their bars, as on a phone. */
const SHORT_NAMES: Record<string, string> = {
  'Federal tax revenues': 'Federal taxes',
  'Tax revenues': 'Taxes',
  'State and local income tax revenues': 'State taxes',
  'State and local income taxes': 'State taxes',
  'Benefit spending': 'Benefits',
  'Net impact': 'Net',
};

/** "−$296.5m": each bar in its own unit, the minus before the currency symbol. */
function formatBarAmount(value: number, countryId: CountryId): string {
  const amount = formatCurrencyAbbr(Math.abs(value), countryId, { maximumFractionDigits: 1 });
  return `${value < 0 ? MINUS : ''}${amount}`;
}

/**
 * The report's budgetary impact waterfall. The axis reads in the unit the
 * change is in (millions when it is under a billion), and every bar has
 * its label. Given compared runs, each category has a bar for each run
 * instead: every category that changes in any of them, the net impact last.
 */
export default function BudgetaryImpactSubPage({
  output,
  comparedRuns,
  chartHeight: chartHeightProp,
  fillHeight = false,
}: Props) {
  const mobile = useMobileChartLayout();
  const { height: viewportHeight } = useViewportSize();
  const countryId = useCurrentCountry();
  const metadata = useSelector((state: RootState) => state.metadata);
  const chartHeight = chartHeightProp ?? getClampedChartHeight(viewportHeight, mobile);

  const budgetaryImpact = output.budget.budgetary_impact;

  if (comparedRuns && comparedRuns.length > 1) {
    return (
      <BudgetComparison
        runs={comparedRuns}
        countryId={countryId}
        mobile={mobile}
        height={fillHeight ? undefined : chartHeight}
      />
    );
  }

  const items: WaterfallItem[] = budgetCategories(output, countryId, { mobile });

  // The unit comes from the bars' full extents, running totals included.
  const unit = pickCurrencyUnit(computeWaterfallData(items, String).flatMap((d) => d.range));
  const toAmount = (valueInUnit: number) => valueInUnit * unit.divisor;

  const hoverMessage = (name: string, amount: number) => {
    const nameLower = name.toLowerCase();
    const isTax = nameLower.includes('tax');
    const object = isTax
      ? nameLower
      : nameLower.includes('benefit')
        ? 'benefit spending'
        : 'the budget deficit';
    return absoluteChangeMessage('This reform', object, isTax ? amount : -amount, 0, (v) =>
      formatBillions(v, countryId)
    );
  };

  const data = computeWaterfallData(
    items.map((item) => ({ ...item, value: item.value / unit.divisor })),
    (value) => formatBarAmount(toAmount(value), countryId)
  ).map((datum) => ({
    ...datum,
    hoverText: tooltipText(hoverMessage(datum.name, toAmount(datum.value))),
  }));

  const symbol = currencySymbol(countryId);
  const unitName = `${symbol}${unit.suffix}`;
  const chartProps = {
    data,
    yAxisTitles: [`Budgetary impact (${unitName})`, `Impact (${unitName})`],
    formatTick: (value: number, decimals: number) =>
      formatUnitAmount(value, unit, symbol, decimals),
    formatBarLabel: (value: number) => formatBarAmount(toAmount(value), countryId),
    fillColor: (datum: WaterfallDatum) => getBudgetFillColor(datum, budgetaryImpact),
    tooltipContent: <BudgetWaterfallTooltip />,
    shortNames: SHORT_NAMES,
  };

  if (fillHeight) {
    return <ReportWaterfallChart {...chartProps} fillHeight />;
  }

  return (
    <ChartContainer
      title={getBudgetChartTitle(budgetaryImpact, countryId, metadata)}
      downloadFilename="budgetary-impact.svg"
      csvFilename="budgetary-impact.csv"
      csvData={getBudgetCsvRows(output, countryId)}
    >
      <ReportWaterfallChart {...chartProps} height={chartHeight} />
    </ChartContainer>
  );
}

/**
 * The budget's categories for each compared run, side by side: every
 * category that changes in any run, in one unit, the net impact last, its
 * bars colored by each run's own net impact as the waterfall colors its own.
 */
function BudgetComparison({
  runs,
  countryId,
  mobile,
  height,
}: {
  runs: readonly ComparedRun[];
  countryId: CountryId;
  mobile: boolean;
  height?: number;
}) {
  const everyCategory = runs.map((run) =>
    budgetCategories(run.output, countryId, { mobile, keepZero: true })
  );
  const kept = everyCategory[0]
    .map((_category, index) => index)
    .filter((index) => everyCategory.some((categories) => categories[index].value !== 0));
  const totalIndex = kept.length > 1 ? kept.length - 1 : -1;
  const unit = pickCurrencyUnit(
    everyCategory.flatMap((categories) => kept.map((index) => categories[index].value))
  );
  const symbol = currencySymbol(countryId);
  const unitName = `${symbol}${unit.suffix}`;
  const chartRuns = runs.map((run, runIndex) => ({
    key: run.key,
    bars: kept.map((index) => {
      const value = everyCategory[runIndex][index].value;
      return { value: value / unit.divisor, label: formatBarAmount(value, countryId) };
    }),
  }));
  // As the waterfall colors its bars: the net impact by its sign, the others by theirs.
  const fill = (value: number, categoryIndex: number) =>
    categoryIndex === totalIndex
      ? value < 0
        ? colors.gray[600]
        : colors.primary[700]
      : value >= 0
        ? colors.primary[500]
        : colors.gray[600];
  const chart = (
    <RunComparisonBarChart
      categories={kept.map((index) => everyCategory[0][index].name)}
      runs={chartRuns}
      fill={fill}
      formatTick={(value, ticks) => formatUnitAmount(value, unit, symbol, tickDecimals([...ticks]))}
      axisTitles={[`Budgetary impact (${unitName})`, `Impact (${unitName})`]}
      categoryNames={{ shortNames: SHORT_NAMES }}
      zeroLine
      height={height}
    />
  );
  // The watermark under the chart, as the single run's waterfall has it.
  return height === undefined ? (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ flex: 1, minHeight: 0 }}>{chart}</div>
      <div style={{ flexShrink: 0 }}>
        <ChartWatermark />
      </div>
    </div>
  ) : (
    <div>
      {chart}
      <ChartWatermark />
    </div>
  );
}
