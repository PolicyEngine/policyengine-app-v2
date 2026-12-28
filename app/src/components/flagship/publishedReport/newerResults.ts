import type { QueryClient } from '@tanstack/react-query';
import type { V2ReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { newerRunId, type PublishableHousehold } from '@/hooks/useReportHouseholdCards';
import { calculateEarningsChart, type EarningsChartRun } from '@/hooks/useV2HouseholdVariation';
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
  /** The report's newer run; null when only a household has one. */
  reportRunId: string | null;
  /** The blocks of the public page. */
  published: ContentBlock[];
  /** The blocks as the author has them, whose charts move with the page's. */
  unsaved: ContentBlock[];
  /** The report's households: one that the owner took off the report isn't moved. */
  households: PublishableHousehold[];
}

/**
 * Finds the newer results of the households on a public page, and calculates
 * their charts across earnings again on them. A household whose results can't
 * be moved stays as the page shows it, and `kept` says why. The charts of a
 * household report's page are of the report's own run, so one that can't be
 * calculated rejects: the page can't have the newer run without it.
 */
export async function findNewerResults(
  { countryId, report, reportRunId, published, unsaved, households }: NewerResultsRequest,
  queryClient: QueryClient
): Promise<{ results: NewerResults[]; kept: string[] }> {
  /** The household's charts, on the page or added to it since, calculated on the run. */
  const chartsOn = async (
    householdReport: EarningsChartRun['report'],
    runId: string,
    reportId: string | null
  ) => {
    const charted = new Set(
      [...published, ...unsaved].flatMap((block) =>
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

  const onPage = new Set(householdsOnPage(published).map((household) => household.report_id));
  const moves = await Promise.all(
    households
      .filter(({ card }) => onPage.has(card.report_id))
      .map(async (listed): Promise<NewerResults | string | null> => {
        const keeps = (reason: string) =>
          `${listed.card.name} keeps its earlier results. ${reason}`;
        const household = await withCurrentRunRead(listed);
        const runId = newerRunId(household);
        if (!runId) {
          const reason = whyNoNewerResults(household);
          // Only a household that has nothing newer beside a report that has is worth a word.
          return reason || reportRunId ? keeps(reason ?? 'It has no newer ones.') : null;
        }
        try {
          const { report_id: reportId } = listed.card;
          return {
            reportId,
            runId,
            charts: await chartsOn(household.current!.report!, runId, reportId),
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

/** The household with its current run read again, if it had not finished when it was read. */
async function withCurrentRunRead(household: PublishableHousehold): Promise<PublishableHousehold> {
  const { current } = household;
  const lastStatus = current?.report?.run?.status;
  if (!current || lastStatus === 'succeeded' || lastStatus === 'failed') {
    return household;
  }
  const { data } = await current.refetch();
  return { ...household, current: { ...current, report: data } };
}

/** Why the household's current run can't be shown; null when it has no later one. */
function whyNoNewerResults({ current }: PublishableHousehold): string | null {
  if (!current) {
    return null;
  }
  switch (current.report?.run?.status) {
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
