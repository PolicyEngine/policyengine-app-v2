import { IconReceipt2, IconUsers } from '@tabler/icons-react';
import { uncalculatedVariables, type V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { V2ListedRun } from '@/api/v2ReportRuns';
import { householdMetrics } from '@/components/flagship/report/household/householdMetrics';
import { money, signedMoney } from '@/components/flagship/report/household/householdMoney';
import ReportRunHistory, {
  type ReportRunHistoryProps,
  type RunFigure,
} from '@/components/flagship/report/ReportRunHistory';
import RunFigureCards, {
  type RunFigureRow,
  type RunFigureSection,
} from '@/components/flagship/report/RunFigureCards';
import { headlinePhrase } from '@/components/flagship/ReportContents';
import { useV2HouseholdRunReads } from '@/hooks/useV2Reports';
import type { CountryId } from '@/libs/countries';
import {
  householdResultRowVariables,
  householdResultRowVariablesById,
  type FlagshipHouseholdImpact,
} from '@/libs/flagship/householdRun';
import { runKeyTexts } from '@/libs/flagship/reportRunVersions';
import { householdRunFromV2Report } from '@/libs/flagship/v2HouseholdRun';
import type { V2HouseholdItem } from '@/types/v2Households';

type HouseholdRunHistoryProps = Omit<
  ReportRunHistoryProps,
  'figureTitle' | 'figures' | 'renderComparison'
> & {
  countryId: CountryId;
  reportId: string;
  /** The shown run's result, as the page read it; null while it is read, or when it can't be. */
  shownImpact: FlagshipHouseholdImpact | null;
  /** The page could not read the shown run's result. */
  shownFailed: boolean;
  /**
   * The shown run's report as stored, before the page calculated what it
   * lacked: a comparison reads each run as stored.
   */
  shownRead: V2HouseholdReportItem | undefined;
  /** The saved household the report calculates, which each run's result is read against. */
  stored: V2HouseholdItem | undefined;
  /** The saved household could not be read, so no run's result can be. */
  storedFailed: boolean;
  /** The report compares a reform, or calculates the household under one policy alone. */
  runsReform: boolean;
};

/**
 * The "Run history" of a household report: each succeeded run's figure in
 * the Overview's words ("$1,500 annual net income gain"), and, for two to
 * five checked runs, the net income and each amount the reform changes, in
 * the oldest and the newest of them. Drawn only once the tab opens, it
 * reads each other succeeded run once; the shown run is the page's own read.
 */
export default function HouseholdRunHistory({
  countryId,
  reportId,
  shownImpact,
  shownFailed,
  shownRead,
  stored,
  storedFailed,
  runsReform,
  ...history
}: HouseholdRunHistoryProps) {
  const otherRunIds = (history.runs ?? [])
    .filter((run) => run.status === 'succeeded' && run.id !== history.shownRunId)
    .map((run) => run.id);
  const reads = useV2HouseholdRunReads(countryId, reportId, otherRunIds);

  /** A succeeded run's result: the page's own for the one shown; undefined while read; null if unreadable. */
  const impactOf = (runId: string): FlagshipHouseholdImpact | null | undefined => {
    if (runId === history.shownRunId) {
      return shownImpact ?? (shownFailed ? null : undefined);
    }
    // A read that fails again keeps the result it gave.
    const read = reads.get(runId);
    if (read?.data && stored) {
      try {
        return householdRunFromV2Report(read.data, stored);
      } catch {
        return null;
      }
    }
    return read?.isError || (!stored && storedFailed) ? null : undefined;
  };

  /** A run's report as stored: the page's read for the one shown. */
  const storedReportOf = (runId: string): V2HouseholdReportItem | undefined =>
    runId === history.shownRunId ? shownRead : reads.get(runId)?.data;

  /**
   * A run's result as its stored report gives it, as each other run's read
   * does; the shown run's completed result if its stored report can't be read.
   */
  const comparedImpactOf = (runId: string): FlagshipHouseholdImpact | null | undefined => {
    if (runId === history.shownRunId && shownRead && stored) {
      try {
        return householdRunFromV2Report(shownRead, stored);
      } catch {
        return impactOf(runId);
      }
    }
    return impactOf(runId);
  };

  const figureOf = (impact: FlagshipHouseholdImpact | null | undefined): RunFigure =>
    impact === undefined
      ? { state: 'loading' }
      : impact === null
        ? { state: 'unavailable' }
        : {
            state: 'ready',
            text: headlinePhrase(householdMetrics(impact.netIncome, countryId, { runsReform })[0]),
          };
  const figures = Object.fromEntries(
    [history.shownRunId, ...otherRunIds].map((runId) => [runId, figureOf(impactOf(runId))])
  );

  const renderComparison = (runs: readonly V2ListedRun[]) => {
    const keys = runKeyTexts(runs, countryId);
    const oldest = comparedImpactOf(runs[0].id);
    const newest = comparedImpactOf(runs[runs.length - 1].id);
    if (!oldest || !newest) {
      return null;
    }
    const amount = (value: number) => money(value, countryId);
    const change = (value: number) => signedMoney(value, countryId);
    const netIncomeRows: RunFigureRow[] = runsReform
      ? [
          {
            name: 'Current law',
            oldest: oldest.netIncome.baseline,
            newest: newest.netIncome.baseline,
          },
          { name: 'Reform', oldest: oldest.netIncome.reform, newest: newest.netIncome.reform },
          {
            name: 'Change',
            oldest: oldest.netIncome.change,
            newest: newest.netIncome.change,
            format: change,
            total: true,
          },
        ]
      : [
          {
            name: 'Current law',
            oldest: oldest.netIncome.baseline,
            newest: newest.netIncome.baseline,
          },
        ];
    const sections: RunFigureSection[] = [
      {
        title: 'Net income',
        icon: IconUsers,
        rows: netIncomeRows,
        // The amounts read unsigned, as the Overview writes them; a change signed.
        format: amount,
        formatDifference: change,
      },
    ];
    if (runsReform) {
      // Each amount the reform changes in either run, in the newer run's order.
      const lines = [...newest.changes];
      for (const line of oldest.changes) {
        if (!lines.some((kept) => kept.id === line.id)) {
          lines.push(line);
        }
      }
      // "Other", the remainder, stays last, as in the household report.
      lines.sort((first, second) => Number(first.id === 'other') - Number(second.id === 'other'));
      // A run whose stored result lacks a row's variables has no amount
      // there, nor in "Other", which would hold what those variables change.
      const rowVariables = householdResultRowVariablesById(countryId);
      const allRowVariables = householdResultRowVariables(countryId);
      const lackedBy = (runId: string) => {
        const report = storedReportOf(runId);
        return new Set(report ? uncalculatedVariables(report, allRowVariables) : []);
      };
      const oldestLacks = lackedBy(runs[0].id);
      const newestLacks = lackedBy(runs[runs.length - 1].id);
      const effectIn = (impact: FlagshipHouseholdImpact, lacks: Set<string>, lineId: string) => {
        const variables = lineId === 'other' ? allRowVariables : (rowVariables.get(lineId) ?? []);
        return variables.some((variable) => lacks.has(variable))
          ? null
          : (impact.changes.find((line) => line.id === lineId)?.effect ?? 0);
      };
      sections.push({
        title: 'What changes',
        icon: IconReceipt2,
        namesHeading: 'Taxes and benefits',
        format: change,
        rows: [
          ...lines.map((line) => ({
            name: line.label,
            oldest: effectIn(oldest, oldestLacks, line.id),
            newest: effectIn(newest, newestLacks, line.id),
          })),
          {
            name: 'Net income',
            oldest: oldest.netIncome.change,
            newest: newest.netIncome.change,
            total: true,
          },
        ],
      });
    }
    return (
      <RunFigureCards oldestKey={keys[0]} newestKey={keys[keys.length - 1]} sections={sections} />
    );
  };

  return (
    <ReportRunHistory
      {...history}
      countryId={countryId}
      figureTitle={runsReform ? 'Household impact' : 'Household net income'}
      figures={figures}
      renderComparison={renderComparison}
    />
  );
}
