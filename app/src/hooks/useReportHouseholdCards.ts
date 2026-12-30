import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import {
  ApiReportHouseholdStore,
  defaultHouseholdName,
  type OwnedReportHousehold,
} from '@/api/reportHouseholdStore';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { V2ReportItem } from '@/api/v2Reports';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useReportHouseholdList } from '@/hooks/useReportHouseholds';
import { v2HouseholdReportAtRunQuery } from '@/hooks/useV2Reports';
import type { CardHousehold } from '@/libs/flagship/outputCards';
import { clampStoreText, MAX_STORE_NAME_LENGTH } from '@/libs/flagship/storeText';

/** A household of a society-wide report, as the page where its owner publishes the report names it. */
interface HouseholdCard {
  /**
   * The household as a card added to the page names it: at the run that the
   * page's cards of it show, so that one page never has two runs of a
   * household, else at its current run.
   */
  card: CardHousehold;
  /** Its owner named it, so the name isn't its place in the report's list. */
  hasOwnName: boolean;
  /** Its current run, when the page shows another; null otherwise. */
  currentRunId: string | null;
}

/** The same, with its household report. */
export interface PublishableHousehold extends HouseholdCard {
  /** Its household report at the run that its cards show. */
  read: {
    /** Undefined until it is read. */
    report: V2HouseholdReportItem | undefined;
    error: Error | null;
    refetch: () => Promise<unknown>;
  };
  /** Its current run has results that are newer than those its cards show. */
  hasNewerRun: boolean;
}

/** Whether `current` has results that are newer than those of the run a page shows. */
export function isNewerRun(
  current: V2ReportItem | undefined,
  shown: V2ReportItem | undefined
): boolean {
  return (
    current?.run?.status === 'succeeded' &&
    (!shown?.run || Date.parse(current.run.created_at) > Date.parse(shown.run.created_at))
  );
}

const NO_HOUSEHOLDS: OwnedReportHousehold[] = [];

/**
 * The households on a society-wide report's Household tab, for the page where
 * its owner publishes the report. The list is read beside the report, before
 * its kind is known, so that the page opens sooner; a household report has
 * none, whatever the list says.
 */
export function useLinkedHouseholds({
  countryId,
  userReportId,
  report,
  reportRunId,
}: {
  countryId: string;
  /** The saved report; null for one that can't be published, whose households aren't read. */
  userReportId: string | null;
  /** The report, once it is read. */
  report: V2ReportItem | undefined;
  /** The saved report's current run; its households run again with it. */
  reportRunId: string | null;
}) {
  const { account } = useV3SavedWork();
  const hasHouseholds = !!report && report.kind !== 'household';
  const store = useMemo(
    () => (account && userReportId ? new ApiReportHouseholdStore(account, userReportId) : null),
    [account, userReportId]
  );
  const { data, isError, isFetchedAfterMount, refetch } = useReportHouseholdList(
    store,
    countryId,
    userReportId
  );

  // The report was run again while the page is open, and its households with it.
  const listedForRun = useRef(reportRunId);
  useEffect(() => {
    const runBefore = listedForRun.current;
    listedForRun.current = reportRunId;
    if (runBefore && runBefore !== reportRunId) {
      void refetch();
    }
  }, [reportRunId, refetch]);

  return {
    households: (hasHouseholds && data) || NO_HOUSEHOLDS,
    /** The list has been read since the page opened: the Household tab's own copy can be out of date. */
    ready: !!report && (!hasHouseholds || (!!data && isFetchedAfterMount && !isError)),
    /** The list could not be read, and nothing is being tried again by itself. */
    failed: hasHouseholds && isError,
    refetch,
    /** Reads the list again, and gives it. */
    readAgain: async (): Promise<OwnedReportHousehold[]> =>
      hasHouseholds ? (await refetch({ throwOnError: true })).data! : NO_HOUSEHOLDS,
  };
}

/**
 * Each household that the owner linked, once, as the cards of a page that shows
 * these households name it, and at their run.
 */
export function householdCardsFor(
  linked: OwnedReportHousehold[],
  report: V2ReportItem,
  shown: CardHousehold[]
): HouseholdCard[] {
  const onPage = new Map<string, CardHousehold>();
  for (const household of shown) {
    if (!onPage.has(household.report_id)) {
      onPage.set(household.report_id, household);
    }
  }
  // Two saved households with the same content have one household report,
  // which a page shows once, under the first one's name.
  const placesTaken = new Map<number, number>();
  const byReport = new Map<string, { entry: OwnedReportHousehold; place: number }>();
  for (const entry of linked) {
    const place = (placesTaken.get(entry.year) ?? 0) + 1;
    placesTaken.set(entry.year, place);
    if (!byReport.has(entry.reportId)) {
      byReport.set(entry.reportId, { entry, place });
    }
  }
  const listed = [...byReport.values()];

  // One household can be on a report over several years in more than one.
  const withYear = (name: string, year: number) => {
    const yearText = report.kind === 'budget_window' ? ` (${year})` : '';
    return `${clampStoreText(name, MAX_STORE_NAME_LENGTH - yearText.length)}${yearText}`;
  };
  const namesTaken = new Set([
    ...[...onPage.values()].map(({ name }) => name),
    ...listed.flatMap(({ entry }) => (entry.name ? [withYear(entry.name, entry.year)] : [])),
  ]);
  /**
   * "Household 2" is a place in the list, which can have changed since a card
   * was added: the page's name for a household stays its name, and is no
   * other household's.
   */
  const unnamed = (entry: OwnedReportHousehold, firstPlace: number) => {
    const pageName = onPage.get(entry.reportId)?.name;
    if (pageName) {
      return pageName;
    }
    let place = firstPlace;
    let name = withYear(defaultHouseholdName(place), entry.year);
    while (namesTaken.has(name)) {
      place += 1;
      name = withYear(defaultHouseholdName(place), entry.year);
    }
    namesTaken.add(name);
    return name;
  };

  return listed.map(({ entry, place }) => {
    const shownRunId = onPage.get(entry.reportId)?.run_id;
    return {
      card: {
        report_id: entry.reportId,
        run_id: shownRunId ?? entry.runId,
        name: entry.name ? withYear(entry.name, entry.year) : unnamed(entry, place),
      },
      hasOwnName: !!entry.name,
      currentRunId: shownRunId && shownRunId !== entry.runId ? entry.runId : null,
    };
  });
}

/** The households that a page can have cards of, with the household report of each. */
export function useReportHouseholdCards({
  countryId,
  linked,
  report,
  shown,
}: {
  countryId: string;
  /** The report's households, as `useLinkedHouseholds` gives them. */
  linked: OwnedReportHousehold[];
  /** The report, once it is read. */
  report: V2ReportItem | undefined;
  /** The households that the page shows; the first of each counts. */
  shown: CardHousehold[];
}): {
  households: PublishableHousehold[];
  /** Every household's report has been read, or could not be. */
  ready: boolean;
} {
  const cards = useMemo(
    () => (report ? householdCardsFor(linked, report, shown) : []),
    [linked, report, shown]
  );
  const runs = useMemo(
    () =>
      cards.flatMap(({ card, currentRunId }) =>
        [card.run_id, currentRunId].flatMap((runId) =>
          runId ? [{ reportId: card.report_id, runId }] : []
        )
      ),
    [cards]
  );
  const combine = useCallback(
    (reads: UseQueryResult<V2HouseholdReportItem>[]) => {
      const readAt = (reportId: string, runId: string) =>
        reads[runs.findIndex((run) => run.reportId === reportId && run.runId === runId)];
      return {
        households: cards.map((household): PublishableHousehold => {
          const { card, currentRunId } = household;
          const { data: shown, error, refetch } = readAt(card.report_id, card.run_id);
          const current = currentRunId ? readAt(card.report_id, currentRunId).data : undefined;
          return {
            ...household,
            read: { report: shown, error, refetch },
            hasNewerRun: isNewerRun(current, shown),
          };
        }),
        ready: reads.every((read) => !read.isPending),
      };
    },
    [cards, runs]
  );
  return useQueries({
    queries: runs.map(({ reportId, runId }) =>
      v2HouseholdReportAtRunQuery(countryId, reportId, runId)
    ),
    combine,
  });
}
