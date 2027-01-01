import { IconCalendarStats, IconScale, IconSum } from '@tabler/icons-react';
import type { BudgetWindowYear } from '@/api/budgetWindow';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import type { V2ListedRun } from '@/api/v2ReportRuns';
import { economyReportState, type V2ReportItem } from '@/api/v2Reports';
import { budgetWindowColumns } from '@/components/flagship/report/BudgetWindowCard';
import type { ComparedRun } from '@/components/flagship/report/charts/RunComparisonBarChart';
import {
  currentLawFigures,
  currentLawFormats,
} from '@/components/flagship/report/CurrentLawOverview';
import {
  BudgetaryImpactChart,
  IncomeChangeByDecileChart,
  InequalityImpactChart,
  PovertyImpactChart,
  WinnersAndLosersChart,
} from '@/components/flagship/report/economyOutputCards';
import ReportRunHistory, {
  type ReportRunHistoryProps,
  type RunFigure,
} from '@/components/flagship/report/ReportRunHistory';
import RunFigureCards, { type RunFigureRow } from '@/components/flagship/report/RunFigureCards';
import {
  budgetWindowTotalMetric,
  headlinePhrase,
  reportMetrics,
} from '@/components/flagship/ReportContents';
import { useV2RunReads, type V2PageReport } from '@/hooks/useV2Reports';
import type { CountryId } from '@/libs/countries';
import { runKeyTexts } from '@/libs/flagship/reportRunVersions';
import { formatCurrencyAbbr } from '@/utils/formatters';

type EconomyRunHistoryProps = Omit<
  ReportRunHistoryProps,
  'figureTitle' | 'figures' | 'renderComparison'
> & {
  countryId: CountryId;
  /** The report at the run the page shows, as the page read it. */
  report: V2PageReport;
  /** The Overview leads with the state's revenue (leadsWithStateRevenue). */
  stateRevenue: boolean;
  /**
   * The report compares current law with itself, so its Overview lists
   * current-law figures and it has no Economic impacts tab.
   */
  currentLawOnly?: boolean;
};

/** What a run's read gives: an economy run's results, a budget window's, or nothing readable. */
type RunResult =
  | { kind: 'economy'; output: SocietyWideReportOutput }
  | {
      kind: 'budget_window';
      annualImpacts: BudgetWindowYear[];
      totals: BudgetWindowYear;
      windowSize: number;
    }
  | null;

/** A report read at one of its runs, as the history compares it; null when it has no result to read. */
function runResult(report: V2ReportItem): RunResult {
  if (report.kind === 'economy') {
    const { output } = economyReportState(report);
    return output ? { kind: 'economy', output } : null;
  }
  if (report.kind === 'budget_window' && report.status === 'succeeded' && report.result) {
    return {
      kind: 'budget_window',
      annualImpacts: report.result.annualImpacts,
      totals: report.result.totals,
      windowSize: report.budget_window_size || report.result.annualImpacts.length,
    };
  }
  return null;
}

const UNAVAILABLE = 'Unavailable';

/** A current-law-only report's figure: its Overview's total of household net income. */
const CURRENT_LAW_FIGURE_TITLE = 'Total household net income';

/** The run's budgetary impact: its year's, or the window's total. */
const budgetaryImpactOf = (result: NonNullable<RunResult>) =>
  result.kind === 'economy' ? result.output.budget.budgetary_impact : result.totals.budgetaryImpact;

/** A signed amount as the Budget window card writes it: "−$1.0bn", "+$500.0m", "$0.0". */
const signedAmount = (countryId: CountryId) => (value: number) => {
  const text = formatCurrencyAbbr(Math.abs(value), countryId, { maximumFractionDigits: 1 });
  return value > 0 ? `+${text}` : value < 0 ? `−${text}` : text;
};

/**
 * The "Run history" of an economy or budget-window report: each succeeded
 * run's budgetary impact in the Overview's words, and, for two to five
 * checked runs, the Economic impacts tab's five cards drawing every one of
 * them (an economy report), or the budget window's figures of the oldest
 * and the newest (a budget window). Drawn only once the tab opens, it reads
 * each other succeeded run once; the shown run is the page's own read.
 */
export default function EconomyRunHistory({
  countryId,
  report,
  stateRevenue,
  currentLawOnly = false,
  ...history
}: EconomyRunHistoryProps) {
  const otherRunIds = (history.runs ?? [])
    .filter((run) => run.status === 'succeeded' && run.id !== history.shownRunId)
    .map((run) => run.id);
  const reads = useV2RunReads(countryId, report.id, otherRunIds);
  const shownResult = runResult(report);

  /** A succeeded run's results: the page's own for the one shown; undefined while read. */
  const resultOf = (runId: string): RunResult | undefined => {
    if (runId === history.shownRunId) {
      return shownResult;
    }
    const read = reads.get(runId);
    if (read?.data) {
      return runResult(read.data);
    }
    return read?.isError ? null : undefined;
  };

  const figureOf = (result: RunResult | undefined): RunFigure => {
    if (result === undefined) {
      return { state: 'loading' };
    }
    if (result === null) {
      return { state: 'unavailable' };
    }
    if (currentLawOnly) {
      // The Overview's total of household net income; a budget window's results have none.
      const income = result.kind === 'economy' ? result.output.budget.baseline_net_income : NaN;
      return Number.isFinite(income)
        ? {
            state: 'ready',
            text: headlinePhrase({
              value: formatCurrencyAbbr(income, countryId, { maximumFractionDigits: 1 }),
              label: CURRENT_LAW_FIGURE_TITLE,
            }),
          }
        : { state: 'unavailable' };
    }
    const metric =
      result.kind === 'economy'
        ? reportMetrics(result.output, countryId, { stateRevenue })[0]
        : budgetWindowTotalMetric(result.totals.budgetaryImpact, result.windowSize, countryId);
    // The Overview writes a figure it can't read as "Unavailable", as the row does.
    return metric.value === UNAVAILABLE || !Number.isFinite(budgetaryImpactOf(result))
      ? { state: 'unavailable' }
      : { state: 'ready', text: headlinePhrase(metric) };
  };
  const figures = Object.fromEntries(
    [history.shownRunId, ...otherRunIds].map((runId) => [runId, figureOf(resultOf(runId))])
  );

  const renderComparison = (runs: readonly V2ListedRun[]) => {
    const keys = runKeyTexts(runs, countryId);
    const results = runs.map((run) => resultOf(run.id));
    if (currentLawOnly) {
      return currentLawComparison(results[0], results[results.length - 1], keys);
    }
    const economyRuns: ComparedRun[] = results.flatMap((result, index) =>
      result?.kind === 'economy' ? [{ key: keys[index], output: result.output }] : []
    );
    if (economyRuns.length === runs.length) {
      const newest = economyRuns[economyRuns.length - 1].output;
      return (
        <>
          <BudgetaryImpactChart output={newest} comparedRuns={economyRuns} fullWidth />
          <IncomeChangeByDecileChart output={newest} comparedRuns={economyRuns} fullWidth />
          <WinnersAndLosersChart output={newest} comparedRuns={economyRuns} fullWidth />
          <PovertyImpactChart output={newest} comparedRuns={economyRuns} fullWidth />
          <InequalityImpactChart output={newest} comparedRuns={economyRuns} fullWidth />
        </>
      );
    }
    const oldest = results[0];
    const newest = results[results.length - 1];
    if (oldest?.kind !== 'budget_window' || newest?.kind !== 'budget_window') {
      return null;
    }
    const format = signedAmount(countryId);
    const years = newest.annualImpacts.map((impact) => String(impact.year));
    for (const impact of oldest.annualImpacts) {
      if (!years.includes(String(impact.year))) {
        years.push(String(impact.year));
      }
    }
    years.sort();
    const budgetIn = (result: typeof oldest, year: string) =>
      result.annualImpacts.find((impact) => String(impact.year) === year)?.budgetaryImpact ?? null;
    const yearRows: RunFigureRow[] = [
      ...years.map((year) => ({
        name: year,
        oldest: budgetIn(oldest, year),
        newest: budgetIn(newest, year),
      })),
      {
        name: 'Total',
        oldest: oldest.totals.budgetaryImpact,
        newest: newest.totals.budgetaryImpact,
        total: true,
      },
    ];
    const columns = budgetWindowColumns(countryId, report.region_code ?? undefined, [
      ...oldest.annualImpacts,
      oldest.totals,
      ...newest.annualImpacts,
      newest.totals,
    ]);
    const totalRows: RunFigureRow[] = columns.map((column, index) => ({
      name: column.label,
      oldest: column.value(oldest.totals),
      newest: column.value(newest.totals),
      total: index === columns.length - 1,
    }));
    return (
      <RunFigureCards
        oldestKey={keys[0]}
        newestKey={keys[keys.length - 1]}
        sections={[
          {
            title: 'Budget window',
            icon: IconCalendarStats,
            namesHeading: 'Year',
            rows: yearRows,
            format,
          },
          { title: 'Total', icon: IconSum, rows: totalRows, format },
        ]}
      />
    );
  };

  /** The Overview's current-law figures of the oldest and the newest compared runs. */
  const currentLawComparison = (
    oldest: RunResult | undefined,
    newest: RunResult | undefined,
    keys: readonly string[]
  ) => {
    if (oldest?.kind !== 'economy' || newest?.kind !== 'economy') {
      return null;
    }
    const { write, change } = currentLawFormats(countryId);
    const oldestFigures = currentLawFigures(oldest.output, countryId);
    const newestFigures = currentLawFigures(newest.output, countryId);
    const figuresByLabel = [...oldestFigures];
    for (const figure of newestFigures) {
      if (!figuresByLabel.some((kept) => kept.label === figure.label)) {
        figuresByLabel.push(figure);
      }
    }
    const valueIn = (figureList: typeof oldestFigures, label: string) =>
      figureList.find((figure) => figure.label === label)?.value ?? null;
    const rows: RunFigureRow[] = figuresByLabel.map(({ label, kind }) => ({
      name: label,
      oldest: valueIn(oldestFigures, label),
      newest: valueIn(newestFigures, label),
      format: write[kind],
      formatDifference: change[kind],
    }));
    return (
      <RunFigureCards
        oldestKey={keys[0]}
        newestKey={keys[keys.length - 1]}
        sections={[{ title: 'Current law', icon: IconScale, rows, format: write.money }]}
      />
    );
  };

  return (
    <ReportRunHistory
      {...history}
      countryId={countryId}
      figureTitle={currentLawOnly ? CURRENT_LAW_FIGURE_TITLE : 'Budgetary impact'}
      figures={figures}
      renderComparison={renderComparison}
    />
  );
}
