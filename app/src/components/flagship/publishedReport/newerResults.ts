import type { QueryClient } from '@tanstack/react-query';
import type { OwnedReportHousehold } from '@/api/reportHouseholdStore';
import type { V2ReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { householdCardsFor, isNewerRun } from '@/hooks/useReportHouseholdCards';
import { calculateEarningsChart, type EarningsChartRun } from '@/hooks/useV2HouseholdVariation';
import { v2ReportAtRunQuery } from '@/hooks/useV2Reports';
import type { CardChart } from '@/libs/flagship/outputCards';
import {
  householdsOnPage,
  type ContentBlock,
  type NewerResults,
} from '@/libs/flagship/publicationContent';

interface NewerResultsRequest {
  countryId: string;
  /** The report whose page it is, at any of its runs. */
  report: V2ReportItem;
  /** The run that the report's own cards move to; null when they stay at theirs. */
  reportRunId: string | null;
  /** The blocks of the page that is sent. */
  page: ContentBlock[];
  /** The blocks as the author has them, whose households and charts move with the page's. */
  unsaved: ContentBlock[];
  /** The report's households: one that the owner took off the report isn't moved. */
  linked: OwnedReportHousehold[];
}

/**
 * Finds the newer results of the households on a page, and calculates their
 * charts across earnings again on them. A household whose results can't be
 * moved stays as the page shows it, and `kept` says why. The charts of a
 * household report's page are of the report's own run, so one that can't be
 * calculated rejects: the page can't have the newer run without it.
 */
export async function findNewerResults(
  { countryId, report, reportRunId, page, unsaved, linked }: NewerResultsRequest,
  queryClient: QueryClient
): Promise<{ results: NewerResults[]; kept: string[] }> {
  /** The household's charts, on the page or added to it since, calculated on the run. */
  const chartsOn = async (
    householdReport: EarningsChartRun['report'],
    runId: string,
    reportId: string | null
  ) => {
    const charted = new Set(
      [...page, ...unsaved].flatMap((block) =>
        block.type === 'output' && block.chart && (block.household?.report_id ?? null) === reportId
          ? [block.chart.variable]
          : []
      )
    );
    return new Map<string, CardChart>(
      await Promise.all(
        [...charted].map(
          async (variable): Promise<[string, CardChart]> => [
            variable,
            await calculateEarningsChart(
              { countryId, report: householdReport, runId, variable },
              queryClient
            ),
          ]
        )
      )
    );
  };

  if (report.kind === 'household') {
    if (!reportRunId) {
      return { results: [], kept: [] };
    }
    const charts = await chartsOn(report, reportRunId, null).catch((error: unknown) => {
      throw new Error(reasonOf(error), { cause: error });
    });
    const results = charts.size > 0 ? [{ reportId: null, runId: reportRunId, charts }] : [];
    return { results, kept: [] };
  }

  const reportAtNewerRun = reportRunId
    ? await readReport(countryId, report.id, reportRunId, queryClient)
    : null;
  const pageReports = new Set(householdsOnPage(page).map((household) => household.report_id));
  // The author's own blocks have the households' present names.
  const shownHouseholds = householdsOnPage([...unsaved, ...page]);
  const shownReports = new Set(shownHouseholds.map((household) => household.report_id));
  const moves = await Promise.all(
    householdCardsFor(linked, report, shownHouseholds)
      .filter(({ card }) => shownReports.has(card.report_id))
      .map(async ({ card, currentRunId }): Promise<NewerResults | string | null> => {
        const { report_id: reportId } = card;
        const keeps = (reason: string) => `${card.name} keeps its earlier results. ${reason}`;
        const readAt = (runId: string) => readReport(countryId, reportId, runId, queryClient);
        const [shown, current] = await Promise.all([
          readAt(card.run_id),
          currentRunId ? readAt(currentRunId) : undefined,
        ]);
        if (!currentRunId || !isNewerRun(current, shown)) {
          const reason = currentRunId ? whyNotShown(current) : null;
          // One without newer results is worth a word when the report moves to another version.
          const leftBehind =
            !!reportAtNewerRun &&
            pageReports.has(reportId) &&
            shown?.run?.policyengine_version !== reportAtNewerRun.run?.policyengine_version;
          return reason || leftBehind ? keeps(reason ?? 'It has no newer ones.') : null;
        }
        try {
          return {
            reportId,
            runId: currentRunId,
            charts: await chartsOn(current as EarningsChartRun['report'], currentRunId, reportId),
          };
        } catch (error) {
          return keeps(reasonOf(error));
        }
      })
  );
  return {
    results: moves.filter((move) => move !== null && typeof move !== 'string'),
    kept: moves.filter((move) => typeof move === 'string'),
  };
}

const hasFinished = (report: V2ReportItem | undefined) =>
  report?.run?.status === 'succeeded' || report?.run?.status === 'failed';

/** A report at one of its runs, read again unless that run had finished; undefined when it can't be. */
const readReport = (
  countryId: string,
  reportId: string,
  runId: string,
  queryClient: QueryClient
): Promise<V2ReportItem | undefined> =>
  queryClient
    .fetchQuery({
      ...v2ReportAtRunQuery(countryId, reportId, runId),
      staleTime: ({ state }) => (hasFinished(state.data) ? Infinity : 0),
    })
    .catch(() => undefined);

/** Why a household's current run can't be shown; null when it only isn't later than the page's. */
function whyNotShown(current: V2ReportItem | undefined): string | null {
  switch (current?.run?.status) {
    case 'succeeded':
      return null;
    case 'failed':
      return 'Its newer calculation failed.';
    case undefined:
      return 'Its newer ones could not be loaded.';
    default:
      return 'Its newer ones are still being calculated.';
  }
}

/** Why a chart can't be calculated on a newer run: API v2 has only one version to calculate it on. */
const reasonOf = (error: unknown) =>
  isV2ApiError(error, 409)
    ? 'Recalculate the report to use its newer results.'
    : (error as Error).message;
