import { useMemo, useState, type ComponentType } from 'react';
import { useSelector } from 'react-redux';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { economyReportState, simulationPolicyId } from '@/api/v2Reports';
import PolicyValuesTable, { provisionsColumn } from '@/components/flagship/PolicyValuesTable';
import AllYearsView from '@/components/flagship/report/AllYearsView';
import BudgetWindowCard from '@/components/flagship/report/BudgetWindowCard';
import BudgetaryImpactByProgramSubPage from '@/components/flagship/report/charts/BudgetaryImpactByProgramSubPage';
import BudgetaryImpactSubPage from '@/components/flagship/report/charts/BudgetaryImpactSubPage';
import {
  getBudgetCsvRows,
  getDetailedBudgetCsvRows,
} from '@/components/flagship/report/charts/budgetChartUtils';
import DeepPovertyImpactByAgeSubPage from '@/components/flagship/report/charts/DeepPovertyImpactByAgeSubPage';
import DeepPovertyImpactByGenderSubPage from '@/components/flagship/report/charts/DeepPovertyImpactByGenderSubPage';
import {
  getDecileAverageCsvRows,
  getDecileRelativeCsvRows,
  getWinnersLosersCsvRows,
  WINNERS_LOSERS_CATEGORIES,
  type DecileBreakdown,
} from '@/components/flagship/report/charts/distributionalChartUtils';
import DistributionalImpactIncomeAverageSubPage from '@/components/flagship/report/charts/DistributionalImpactIncomeAverageSubPage';
import DistributionalImpactIncomeRelativeSubPage from '@/components/flagship/report/charts/DistributionalImpactIncomeRelativeSubPage';
import { getInequalityCsvRows } from '@/components/flagship/report/charts/inequalityChartUtils';
import InequalityImpactSubPage from '@/components/flagship/report/charts/InequalityImpactSubPage';
import { POVERTY_AGE_CSV_LABELS } from '@/components/flagship/report/charts/povertyAgeGroups';
import {
  getPovertyByAgeCsvRows,
  getPovertyByGenderCsvRows,
  getPovertyByRaceCsvRows,
} from '@/components/flagship/report/charts/povertyChartUtils';
import PovertyImpactByAgeSubPage from '@/components/flagship/report/charts/PovertyImpactByAgeSubPage';
import PovertyImpactByGenderSubPage from '@/components/flagship/report/charts/PovertyImpactByGenderSubPage';
import PovertyImpactByRaceSubPage from '@/components/flagship/report/charts/PovertyImpactByRaceSubPage';
import type { ComparedRun } from '@/components/flagship/report/charts/RunComparisonBarChart';
import WinnersLosersIncomeDecileSubPage from '@/components/flagship/report/charts/WinnersLosersIncomeDecileSubPage';
import ReportChartCard, { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import ReportDynamics from '@/components/flagship/report/ReportDynamics';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import { leadsWithStateRevenue, reportMetrics } from '@/components/flagship/ReportContents';
import ReportHeadlineNumbers from '@/components/flagship/ReportHeadlineNumbers';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { SegmentedControl } from '@/components/ui';
import { useSharedChart } from '@/contexts/SharedChartContext';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV2ReportBaselineName } from '@/hooks/useV2ReportBaselineName';
import { useV2ReportProvisions } from '@/hooks/useV2ReportProvisions';
import { useV2Report, useV2WindowYearEconomies, type V2PageReport } from '@/hooks/useV2Reports';
import { useV3Variables } from '@/hooks/useV3Variables';
import type { CountryId } from '@/libs/countries';
import {
  budgetWindowYears,
  v2WindowYearStatuses,
  type BudgetWindowSpan,
} from '@/libs/flagship/budgetWindowYears';
import { OUTPUT_CARD_TITLES, type OutputCardKey } from '@/libs/flagship/outputCards';
import { povertyImpactFilename, povertyMeasureWords } from '@/libs/flagship/povertyMeasures';
import { reportBaselineLabel } from '@/libs/flagship/reportBaseline';
import { SHOW_BUDGET_BY_PROGRAMME } from '@/libs/flagship/reportCards';
import type { RootState } from '@/store';

/** One chart of an economy report, with the switches it has of its own. */
export interface EconomyChartProperties {
  output: SocietyWideReportOutput;
  /** Takes the whole row of the report page's grid. */
  fullWidth?: boolean;
  /**
   * The report's runs to compare, oldest first (Run history). With two or
   * more, the card draws every run, keeps its switches, enlarged view and
   * SVG download, and has no link to share or CSV, which are of one run.
   */
  comparedRuns?: readonly ComparedRun[];
}

/** The runs a card compares: two or more, else none. */
function runsCompared(comparedRuns: readonly ComparedRun[] | undefined) {
  return comparedRuns && comparedRuns.length > 1 ? comparedRuns : undefined;
}

/** The results a card draws: every compared run's, else the one run's. */
function drawnOutputs(output: SocietyWideReportOutput, comparedRuns?: readonly ComparedRun[]) {
  return runsCompared(comparedRuns)?.map((run) => run.output) ?? [output];
}

const hasBudget = ({ budget }: SocietyWideReportOutput) =>
  Number.isFinite(budget.budgetary_impact) &&
  Number.isFinite(budget.benefit_spending_impact) &&
  Number.isFinite(budget.tax_revenue_impact) &&
  Number.isFinite(budget.state_tax_revenue_impact);

export function BudgetaryImpactChart({ output, fullWidth, comparedRuns }: EconomyChartProperties) {
  const countryId = useCurrentCountry();
  const compared = runsCompared(comparedRuns);
  if (!drawnOutputs(output, compared).every(hasBudget)) {
    return <ResultsMissing />;
  }
  return (
    <ReportChartCard
      title={OUTPUT_CARD_TITLES.budgetary_impact}
      fullWidth={fullWidth}
      downloadFilename="budgetary-impact.svg"
      csvFilename="budgetary-impact.csv"
      csvData={compared ? undefined : getBudgetCsvRows(output, countryId)}
      share={compared ? undefined : { card: 'budgetary_impact', positions: [] }}
    >
      <BudgetaryImpactSubPage output={output} comparedRuns={compared} fillHeight />
    </ReportChartCard>
  );
}

/** The UK's budget by programme. Nothing while SHOW_BUDGET_BY_PROGRAMME is off. */
export function BudgetByProgrammeChart({ output, fullWidth }: EconomyChartProperties) {
  const metadata = useSelector((state: RootState) => state.metadata);
  const variablesStatus = useV3Variables();
  const programmeCsvReason =
    variablesStatus.status === 'loading'
      ? 'Loading programme names'
      : variablesStatus.status === 'error'
        ? 'Could not load the programme names'
        : undefined;
  if (!SHOW_BUDGET_BY_PROGRAMME) {
    return null;
  }
  return (
    <ReportChartCard
      title="Budgetary impact by programme"
      fullWidth={fullWidth}
      downloadFilename="budgetary-impact-by-program.svg"
      csvFilename="budgetary-impact-by-program.csv"
      // Its rows name programmes by variable label: on v2 they wait for the variables.
      csvData={programmeCsvReason ? undefined : getDetailedBudgetCsvRows(output, metadata)}
      csvUnavailableReason={programmeCsvReason}
    >
      {/* Programme names are variable labels (v2 loads them in the background). */}
      <V3VariablesGate label="Loading programme names">
        <BudgetaryImpactByProgramSubPage output={output} fillHeight />
      </V3VariablesGate>
    </ReportChartCard>
  );
}

type DecileMode = 'absolute' | 'relative';
const DECILE_MODE_OPTIONS = [
  { label: 'Absolute', value: 'absolute' as DecileMode },
  { label: 'Relative', value: 'relative' as DecileMode },
];

/** The change in income of each tenth of households, ranked by income or by wealth. */
function IncomeChangeChart({
  output,
  fullWidth,
  breakdown,
  comparedRuns,
}: EconomyChartProperties & { breakdown: DecileBreakdown }) {
  const card =
    breakdown === 'wealth' ? 'income_change_by_wealth_decile' : 'income_change_by_decile';
  const [linkedMode] = useSharedChart(card).positions;
  const [mode, setMode] = useState((linkedMode as DecileMode | undefined) ?? 'absolute');
  const absolute = mode === 'absolute';
  const compared = runsCompared(comparedRuns);
  const available = drawnOutputs(output, compared).every((runOutput) => {
    const deciles = breakdown === 'wealth' ? runOutput.wealth_decile : runOutput.decile;
    const values = absolute ? deciles?.average : deciles?.relative;
    return (
      !!values &&
      !Array.isArray(values) &&
      Object.keys(values).length > 0 &&
      Object.values(values).every(Number.isFinite)
    );
  });
  const Chart = absolute
    ? DistributionalImpactIncomeAverageSubPage
    : DistributionalImpactIncomeRelativeSubPage;
  const chart = (compact: boolean) =>
    available ? (
      <Chart
        output={output}
        comparedRuns={compared}
        breakdown={breakdown}
        compact={compact}
        fillHeight
      />
    ) : (
      <ResultsMissing />
    );
  const filename = `distributional-impact-${breakdown}-${absolute ? 'average' : 'relative'}`;
  return (
    <ReportChartCard
      title={OUTPUT_CARD_TITLES[card]}
      share={compared ? undefined : { card, positions: [mode] }}
      fullWidth={fullWidth}
      focusedContent={chart(false)}
      controls={
        <SegmentedControl
          animated
          value={mode}
          onValueChange={(value) => setMode(value as DecileMode)}
          size="xs"
          options={DECILE_MODE_OPTIONS}
        />
      }
      downloadFilename={`${filename}.svg`}
      csvFilename={`${filename}.csv`}
      csvData={
        !available || compared
          ? undefined
          : absolute
            ? getDecileAverageCsvRows(output, breakdown)
            : getDecileRelativeCsvRows(output, breakdown)
      }
    >
      {/* A new mode fades in rather than snapping. */}
      <div key={mode} className="tw:h-full tw:motion-safe:fade-in-soft">
        {chart(true)}
      </div>
    </ReportChartCard>
  );
}

export function IncomeChangeByDecileChart(properties: EconomyChartProperties) {
  return <IncomeChangeChart {...properties} breakdown="income" />;
}

export function IncomeChangeByWealthDecileChart(properties: EconomyChartProperties) {
  return <IncomeChangeChart {...properties} breakdown="wealth" />;
}

/** The shares of people who gain and lose, in each tenth by income or by wealth. */
function WinnersAndLosersBreakdownChart({
  output,
  fullWidth,
  breakdown,
  comparedRuns,
}: EconomyChartProperties & { breakdown: DecileBreakdown }) {
  const card =
    breakdown === 'wealth' ? 'winners_and_losers_by_wealth_decile' : 'winners_and_losers';
  const compared = runsCompared(comparedRuns);
  const available = drawnOutputs(output, compared).every((runOutput) => {
    const shares = breakdown === 'wealth' ? runOutput.intra_wealth_decile : runOutput.intra_decile;
    return WINNERS_LOSERS_CATEGORIES.every((key) => Number.isFinite(shares?.all?.[key]));
  });
  const chart = (compact: boolean) =>
    available ? (
      <WinnersLosersIncomeDecileSubPage
        output={output}
        comparedRuns={compared}
        breakdown={breakdown}
        compact={compact}
        fillHeight
      />
    ) : (
      <ResultsMissing />
    );
  return (
    <ReportChartCard
      title={OUTPUT_CARD_TITLES[card]}
      share={compared ? undefined : { card, positions: [] }}
      fullWidth={fullWidth}
      // A row for each run needs the height of a card alone in its row.
      contentHeight={compared ? 'alone' : undefined}
      focusedChartHeight={340}
      focusedContent={chart(false)}
      downloadFilename={`winners-losers-${breakdown}-decile.svg`}
      csvFilename={`winners-losers-${breakdown}-decile.csv`}
      csvData={compared ? undefined : getWinnersLosersCsvRows(output, breakdown)}
    >
      {chart(true)}
    </ReportChartCard>
  );
}

export function WinnersAndLosersChart(properties: EconomyChartProperties) {
  return <WinnersAndLosersBreakdownChart {...properties} breakdown="income" />;
}

export function WinnersAndLosersByWealthDecileChart(properties: EconomyChartProperties) {
  return <WinnersAndLosersBreakdownChart {...properties} breakdown="wealth" />;
}

type PovertyDepth = 'regular' | 'deep';
type PovertyBreakdown = 'by-age' | 'by-gender' | 'by-race';

/** The poverty chart's first switch; its values are in shared addresses, so they are the same in every country. */
function getDepthOptions(countryId: string): Array<{ label: string; value: PovertyDepth }> {
  return [
    { label: povertyMeasureWords(countryId, 'poverty').label, value: 'regular' },
    { label: povertyMeasureWords(countryId, 'deep_poverty').label, value: 'deep' },
  ];
}

function getBreakdownOptions(
  depth: PovertyDepth,
  countryId: string
): Array<{ label: string; value: PovertyBreakdown; disabled?: boolean }> {
  const options: Array<{ label: string; value: PovertyBreakdown; disabled?: boolean }> = [
    { label: 'By age', value: 'by-age' },
    { label: 'By gender', value: 'by-gender' },
  ];
  if (countryId === 'us') {
    options.push({
      label: 'By race',
      value: 'by-race',
      disabled: depth === 'deep',
    });
  }
  return options;
}

function hasRates(rate?: { baseline: number; reform: number }) {
  return Number.isFinite(rate?.baseline) && Number.isFinite(rate?.reform);
}

export function PovertyImpactChart({ output, fullWidth, comparedRuns }: EconomyChartProperties) {
  const countryId = useCurrentCountry();
  const [linkedDepth, linkedBreakdown] = useSharedChart('poverty_impact').positions;
  const [povertyDepth, setPovertyDepth] = useState(
    (linkedDepth as PovertyDepth | undefined) ?? 'regular'
  );
  const [povertyBreakdown, setPovertyBreakdown] = useState(
    (linkedBreakdown as PovertyBreakdown | undefined) ?? 'by-age'
  );
  const breakdownOptions = getBreakdownOptions(povertyDepth, countryId);
  const depth = povertyDepth === 'deep' ? 'deep_poverty' : 'poverty';
  const compared = runsCompared(comparedRuns);
  const available = drawnOutputs(output, compared).every((runOutput) => {
    const rates = runOutput.poverty[depth];
    const gender = runOutput.poverty_by_gender?.[depth];
    const race = runOutput.poverty_by_race?.poverty;
    const groups =
      povertyBreakdown === 'by-age'
        ? [rates?.child, rates?.adult, rates?.senior]
        : povertyBreakdown === 'by-gender'
          ? [gender?.male, gender?.female]
          : [race?.white, race?.black, race?.hispanic, race?.other];
    return hasRates(rates?.all) && groups.every(hasRates);
  });

  const handleDepthChange = (value: string) => {
    const newDepth = value as PovertyDepth;
    setPovertyDepth(newDepth);
    const options = getBreakdownOptions(newDepth, countryId);
    const currentOption = options.find((o) => o.value === povertyBreakdown);
    if (!currentOption || currentOption.disabled) {
      setPovertyBreakdown(options[0].value);
    }
  };

  const povertyChart = (compact: boolean) => {
    if (!available) {
      return <ResultsMissing />;
    }
    if (povertyDepth === 'regular') {
      if (povertyBreakdown === 'by-age') {
        return (
          <PovertyImpactByAgeSubPage
            output={output}
            comparedRuns={compared}
            compact={compact}
            fillHeight
          />
        );
      }
      if (povertyBreakdown === 'by-gender') {
        return (
          <PovertyImpactByGenderSubPage
            output={output}
            comparedRuns={compared}
            compact={compact}
            fillHeight
          />
        );
      }
      return (
        <PovertyImpactByRaceSubPage
          output={output}
          comparedRuns={compared}
          compact={compact}
          fillHeight
        />
      );
    }
    if (povertyBreakdown === 'by-age') {
      return (
        <DeepPovertyImpactByAgeSubPage
          output={output}
          comparedRuns={compared}
          compact={compact}
          fillHeight
        />
      );
    }
    return (
      <DeepPovertyImpactByGenderSubPage
        output={output}
        comparedRuns={compared}
        compact={compact}
        fillHeight
      />
    );
  };

  const povertyDownloadFilename = `${povertyImpactFilename(countryId, depth, povertyBreakdown)}.svg`;
  const povertyCsvData = (() => {
    if (!available) {
      return undefined;
    }
    const variable = povertyDepth === 'deep' ? 'deep_poverty' : undefined;
    if (povertyBreakdown === 'by-age') {
      return getPovertyByAgeCsvRows(output, variable, POVERTY_AGE_CSV_LABELS);
    }
    if (povertyBreakdown === 'by-gender') {
      return getPovertyByGenderCsvRows(output, variable);
    }
    return povertyDepth === 'regular' ? getPovertyByRaceCsvRows(output) : undefined;
  })();

  return (
    <ReportChartCard
      title={OUTPUT_CARD_TITLES.poverty_impact}
      share={
        compared
          ? undefined
          : { card: 'poverty_impact', positions: [povertyDepth, povertyBreakdown] }
      }
      fullWidth={fullWidth}
      focusedContent={povertyChart(false)}
      controls={
        <>
          <SegmentedControl
            animated
            value={povertyDepth}
            onValueChange={handleDepthChange}
            size="xs"
            options={getDepthOptions(countryId)}
          />
          <SegmentedControl
            animated
            value={povertyBreakdown}
            onValueChange={(value) => setPovertyBreakdown(value as PovertyBreakdown)}
            size="xs"
            options={breakdownOptions}
          />
        </>
      }
      downloadFilename={povertyDownloadFilename}
      csvFilename={povertyDownloadFilename.replace(/\.svg$/, '.csv')}
      csvData={compared ? undefined : povertyCsvData}
    >
      <div
        key={`${povertyDepth}-${povertyBreakdown}`}
        className="tw:h-full tw:motion-safe:fade-in-soft"
      >
        {povertyChart(true)}
      </div>
    </ReportChartCard>
  );
}

export function InequalityImpactChart({ output, fullWidth, comparedRuns }: EconomyChartProperties) {
  const compared = runsCompared(comparedRuns);
  const available = drawnOutputs(output, compared).every(({ inequality: rates }) =>
    [rates?.gini, rates?.top_10_pct_share, rates?.top_1_pct_share].every(hasRates)
  );
  if (!available) {
    return <ResultsMissing />;
  }
  return (
    <ReportChartCard
      title={OUTPUT_CARD_TITLES.inequality_impact}
      share={compared ? undefined : { card: 'inequality_impact', positions: [] }}
      fullWidth={fullWidth}
      focusedContent={
        <InequalityImpactSubPage output={output} comparedRuns={compared} trimAxisZeros fillHeight />
      }
      downloadFilename="inequality-impact.svg"
      csvFilename="inequality-impact.csv"
      csvData={compared ? undefined : getInequalityCsvRows(output)}
    >
      <InequalityImpactSubPage
        output={output}
        comparedRuns={compared}
        compact
        trimAxisZeros
        fillHeight
      />
    </ReportChartCard>
  );
}

/** What a card of an economy report, or of a report over several years, is drawn from. */
export interface EconomyCardProperties {
  countryId: CountryId;
  /** The report at the run the page shows. */
  report: V2PageReport;
  /** The name of the reform the report was compared with; null when it has no custom baseline. */
  baselineName: string | null;
  fullWidth: boolean;
}

/** The report's results for its own year; null for one over several years. */
function useEconomyOutput(report: V2PageReport): SocietyWideReportOutput | null {
  return useMemo(
    () => (report.kind === 'economy' ? economyReportState(report).output : null),
    [report]
  );
}

function ResultsMissing() {
  return <ErrorState compact title="This report has no results to show here" />;
}

/** A chart as a card: the chart of the report's own results. */
function chartCard(Chart: ComponentType<EconomyChartProperties>) {
  return function ChartCard({ report, fullWidth }: EconomyCardProperties) {
    const output = useEconomyOutput(report);
    return output ? <Chart output={output} fullWidth={fullWidth} /> : <ResultsMissing />;
  };
}

/** What the reform changes, beside current law and what the report was compared with. */
function ReformChangesCard({ countryId, report, baselineName }: EconomyCardProperties) {
  const {
    reportPolicies,
    reportParameters,
    baselinePolicy,
    provisions,
    baselineProvisions,
    provisionsLoading,
  } = useV2ReportProvisions(countryId, report);
  const failed = reportPolicies.failedPolicyIds.length > 0 || reportParameters.status === 'error';
  const baselineLabel = baselineName ?? reportBaselineLabel(null, baselinePolicy);
  const compared = baselineLabel && baselineProvisions.length > 0 ? baselineProvisions : [];
  return (
    <PolicyValuesTable
      title={OUTPUT_CARD_TITLES.reform_changes}
      countryId={countryId}
      columns={[
        ...(compared.length > 0
          ? [{ ...provisionsColumn(compared, baselineLabel!), comparedWith: true }]
          : []),
        provisionsColumn(provisions, 'After'),
      ]}
      recorded={[...compared, ...provisions]}
      status={failed ? 'error' : provisionsLoading ? 'loading' : 'ready'}
      onRetry={() =>
        Promise.all([
          reportPolicies.retry(),
          reportParameters.status === 'error' ? reportParameters.retry() : undefined,
        ])
      }
      emptyText="No policy changes for this report"
    />
  );
}

function DynamicsCard({ countryId, report, baselineName }: EconomyCardProperties) {
  const baselineColumnName = useV2ReportBaselineName(
    countryId,
    report.baseline_simulation?.policy_id,
    baselineName
  );
  return (
    <ReportDynamics
      countryId={countryId}
      year={String(report.year)}
      baselineDynamicId={report.baseline_simulation?.dynamic_id}
      reformDynamicId={report.reform_simulation?.dynamic_id ?? null}
      baselineName={baselineColumnName}
    />
  );
}

/** A region whose report may lead with the state's own revenue (`leadsWithStateRevenue`). */
const SUBNATIONAL_REGION = /^(?:state|congressional_district)\//;

function HeadlineNumbersCard({ countryId, report }: EconomyCardProperties) {
  const output = useEconomyOutput(report);
  const region = report.region_code ?? undefined;
  const { provisions, provisionsLoading } = useV2ReportProvisions(countryId, report);
  // Which budget figure leads depends on what the reform changes.
  const choosing = provisionsLoading && !!region && SUBNATIONAL_REGION.test(region);
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES.headline_numbers}>
      {!output ? (
        <ResultsMissing />
      ) : choosing ? (
        <RunLoading label="Loading the headline numbers" />
      ) : (
        <ReportHeadlineNumbers
          metrics={reportMetrics(output, countryId, {
            stateRevenue: leadsWithStateRevenue(region, provisions),
          })}
        />
      )}
    </ReportFigure>
  );
}

/** The years of a report over several years; none for any other report. */
function windowSpan(report: V2PageReport): BudgetWindowSpan | undefined {
  return report.kind === 'budget_window' && report.year !== null
    ? { startYear: report.year, windowSize: report.budget_window_size }
    : undefined;
}

function AllYearsCard({ countryId, report }: EconomyCardProperties) {
  // Read from React Query's cache, where the page puts the report, so that
  // trying a failed year again reads the report again.
  const { report: read, refetch } = useV2Report(countryId, report.id, {
    runId: report.run?.id ?? null,
  });
  const shown = read ?? report;
  const windowReport = shown.kind === 'budget_window' ? shown : undefined;
  const years = budgetWindowYears(windowSpan(shown), shown.year ?? undefined);
  const economies = useV2WindowYearEconomies({
    countryId,
    window: windowReport,
    years,
    retryWindow: refetch,
  });
  return (
    <ReportFigure title={OUTPUT_CARD_TITLES.all_years}>
      {windowReport && years.length > 0 ? (
        <AllYearsView
          countryId={countryId}
          reformPolicyId={simulationPolicyId(windowReport.reform_simulation)}
          baselinePolicyId={simulationPolicyId(windowReport.baseline_simulation)}
          region={windowReport.region_code ?? undefined}
          years={years}
          outputs={Object.fromEntries(years.map((year) => [year, economies[year].output]))}
          statusByYear={v2WindowYearStatuses(windowReport, years, economies)}
        />
      ) : (
        <ResultsMissing />
      )}
    </ReportFigure>
  );
}

function BudgetByYearCard({ countryId, report }: EconomyCardProperties) {
  const span = windowSpan(report);
  return span ? (
    <BudgetWindowCard
      countryId={countryId}
      reformPolicyId={simulationPolicyId(report.reform_simulation)}
      baselinePolicyId={simulationPolicyId(report.baseline_simulation)}
      region={report.region_code ?? undefined}
      window={span}
    />
  ) : (
    <ResultsMissing />
  );
}

/** The cards of an economy report and of a report over several years, by their keys. */
export const economyOutputCards: Partial<
  Record<OutputCardKey, ComponentType<EconomyCardProperties>>
> = {
  reform_changes: ReformChangesCard,
  dynamics: DynamicsCard,
  headline_numbers: HeadlineNumbersCard,
  budgetary_impact: chartCard(BudgetaryImpactChart),
  income_change_by_decile: chartCard(IncomeChangeByDecileChart),
  winners_and_losers: chartCard(WinnersAndLosersChart),
  poverty_impact: chartCard(PovertyImpactChart),
  inequality_impact: chartCard(InequalityImpactChart),
  income_change_by_wealth_decile: chartCard(IncomeChangeByWealthDecileChart),
  winners_and_losers_by_wealth_decile: chartCard(WinnersAndLosersByWealthDecileChart),
  all_years: AllYearsCard,
  budget_by_year: BudgetByYearCard,
};
