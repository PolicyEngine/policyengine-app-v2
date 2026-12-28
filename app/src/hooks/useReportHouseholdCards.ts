import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  ApiReportHouseholdStore,
  defaultHouseholdName,
  type OwnedReportHousehold,
} from '@/api/reportHouseholdStore';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { PublicationItem } from '@/api/v2Publications';
import type { V2ReportItem } from '@/api/v2Reports';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useReportHouseholdList } from '@/hooks/useReportHouseholds';
import { v2HouseholdReportAtRunQuery } from '@/hooks/useV2Reports';
import type { CardHousehold } from '@/libs/flagship/outputCards';
import { householdsOnPage } from '@/libs/flagship/publicationContent';
import { clampStoreText, MAX_STORE_NAME_LENGTH } from '@/libs/flagship/storeText';

/** One of a society-wide report's households, for the page where its owner publishes the report. */
export interface PublishableHousehold {
  /**
   * The household as a card added to the page names it: at the run that the
   * public page's cards of it show, so that one page never has two runs of a
   * household, else at its current run.
   */
  card: CardHousehold;
  /** Its owner named it, so the name isn't its place in the report's list. */
  hasOwnName: boolean;
  /** Its household report at that run. */
  read: HouseholdReportRead;
  /** The same at its current run, when the public page shows another; null otherwise. */
  current: (HouseholdReportRead & { runId: string }) | null;
}

interface HouseholdReportRead {
  /** Undefined until it is read. */
  report: V2HouseholdReportItem | undefined;
  error: Error | null;
  refetch: () => Promise<{ data?: V2HouseholdReportItem }>;
}

/** The run that "Use the newer results" moves the household to; null when it has none. */
export function newerRunId({ read, current }: PublishableHousehold): string | null {
  const shownRun = read.report?.run;
  const currentRun = current?.report?.run;
  return currentRun?.status === 'succeeded' &&
    (!shownRun || Date.parse(currentRun.created_at) > Date.parse(shownRun.created_at))
    ? currentRun.id
    : null;
}

/** Each household that the owner linked, once, by the name that the publish page has for it. */
function namedHouseholds(entries: OwnedReportHousehold[], severalYears: boolean) {
  const placesTaken = new Map<number, number>();
  const byReport = new Map<string, { entry: OwnedReportHousehold; name: string }>();
  for (const entry of entries) {
    const place = (placesTaken.get(entry.year) ?? 0) + 1;
    placesTaken.set(entry.year, place);
    // Two saved households with the same content have one household report,
    // which a page shows once, under the first one's name.
    if (!byReport.has(entry.reportId)) {
      // One household can be on a report over several years in more than one.
      const yearText = severalYears ? ` (${entry.year})` : '';
      const name = clampStoreText(
        entry.name || defaultHouseholdName(place),
        MAX_STORE_NAME_LENGTH - yearText.length
      );
      byReport.set(entry.reportId, { entry, name: `${name}${yearText}` });
    }
  }
  return [...byReport.values()];
}

/**
 * The households on a society-wide report's Household tab, with the household
 * report of each, for the page where its owner publishes the report. The list
 * is read beside the report, before its kind is known, so that the page opens
 * sooner; a household report has none, whatever the list says.
 */
export function useReportHouseholdCards({
  countryId,
  userReportId,
  report,
  publication,
}: {
  countryId: string;
  /** The saved report; null for one that can't be published, whose households aren't read. */
  userReportId: string | null;
  /** The report, once it is read. */
  report: V2ReportItem | undefined;
  /** The report's public page; null when it isn't published. */
  publication: PublicationItem | null | undefined;
}) {
  const { account } = useV3SavedWork();
  const kind = report?.kind;
  const hasHouseholds = !!kind && kind !== 'household';
  const store = useMemo(
    () => (account && userReportId ? new ApiReportHouseholdStore(account, userReportId) : null),
    [account, userReportId]
  );
  const list = useReportHouseholdList(store, countryId, userReportId);

  const content = publication?.content;
  const wanted = useMemo(() => {
    const onPage = new Map(
      householdsOnPage(content ?? []).map((household) => [household.report_id, household])
    );
    const entries = (hasHouseholds && list.data) || [];
    return namedHouseholds(entries, kind === 'budget_window').map(({ entry, name }) => {
      const shown = onPage.get(entry.reportId);
      const hasOwnName = !!entry.name;
      return {
        card: {
          report_id: entry.reportId,
          run_id: shown?.run_id ?? entry.runId,
          // "Household 2" is a place in the list, which can have changed since
          // it was published: the page's name for it stays one name.
          name: hasOwnName ? name : (shown?.name ?? name),
        },
        hasOwnName,
        currentRunId: shown && shown.run_id !== entry.runId ? entry.runId : null,
      };
    });
  }, [content, hasHouseholds, kind, list.data]);

  const runs = wanted.flatMap(({ card, currentRunId }) =>
    [card.run_id, currentRunId].flatMap((runId) =>
      runId ? [{ reportId: card.report_id, runId }] : []
    )
  );
  const reads = useQueries({
    queries: runs.map(({ reportId, runId }) =>
      v2HouseholdReportAtRunQuery(countryId, reportId, runId)
    ),
  });
  const readAt = (reportId: string, runId: string): HouseholdReportRead => {
    const { data, error, refetch } =
      reads[runs.findIndex((run) => run.reportId === reportId && run.runId === runId)];
    return { report: data, error, refetch };
  };

  return {
    households: wanted.map(
      ({ card, hasOwnName, currentRunId }): PublishableHousehold => ({
        card,
        hasOwnName,
        read: readAt(card.report_id, card.run_id),
        current: currentRunId
          ? { runId: currentRunId, ...readAt(card.report_id, currentRunId) }
          : null,
      })
    ),
    /** Every household's report has been read, or could not be. */
    ready: !!kind && (!hasHouseholds || (!!list.data && reads.every((read) => !read.isPending))),
    /** The list could not be read, and nothing is being tried again by itself. */
    failed: hasHouseholds && list.isError && !list.data,
    refetch: list.refetch,
  };
}
