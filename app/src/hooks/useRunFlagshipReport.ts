import { useEffect, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSelector, useStore } from 'react-redux';
import { reportLinkPath } from '@/api/flagshipReportStore';
import { CURRENT_YEAR } from '@/constants';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { cacheCreatedReport } from '@/hooks/useFlagshipReport';
import {
  cacheSharedReport,
  savedReportQueryKeys,
  useFlagshipReportStore,
  useResolveV2ParameterIds,
} from '@/hooks/useFlagshipStores';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import { fetchModelAssumptionCatalog } from '@/hooks/useV3ModelAssumptions';
import { markDraftRun } from '@/libs/draftReform';
import {
  flagshipReportQueryKeys,
  runFlagshipReport,
  RunReportBaseline,
  RunReportProvision,
  type FlagshipRunRecords,
  type SavedReportChanges,
  type V2FlagshipRunRecords,
} from '@/libs/flagship/runReport';
import { windowSizeWithin } from '@/libs/flagship/supportedYears';
import { getLastSupportedYear } from '@/libs/metadataUtils';
import { v2PolicyKey } from '@/libs/queryKeys';
import { selectV2Catalog, selectV2CatalogVersion } from '@/reducers/metadataReducer';
import { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';

/**
 * Puts what a run created where its report page reads it, so the page
 * opens on the run's own answers rather than reading the saved report,
 * the report and its simulations back one after another. Whatever cannot
 * be put in place, the page reads as before: this never fails a run.
 * `savedReportMoved` is whether the run moved an existing saved report onto
 * itself (a transfer) rather than creating one: a created one has no
 * households on it yet, and a moved one's aren't known here.
 */
function cacheRunRecords(
  queryClient: QueryClient,
  countryId: string,
  records: FlagshipRunRecords,
  savedReportMoved: boolean
): void {
  try {
    cacheCreatedReport(queryClient, records);
    if (records.savedReport) {
      cacheSharedReport(
        queryClient,
        countryId,
        records.savedReport,
        savedReportMoved ? undefined : []
      );
    }
  } catch {
    // The page reads them itself.
  }
}

/**
 * cacheRunRecords for a run on API v2: the saved report goes where the
 * report page's `/v2/shared-reports` read and its record lookup (`scope`,
 * the session's, and the report's `link`) find it, and each policy the run
 * made where `GET /v2/policies/{id}` would put it. The report itself is
 * still read, as that read is also the one repeated while it calculates.
 * Whatever cannot be put in place, the page reads as before.
 */
export function cacheV2RunRecords(
  queryClient: QueryClient,
  countryId: string,
  scope: string,
  link: string,
  records: V2FlagshipRunRecords,
  savedReportMoved: boolean
): void {
  try {
    if (records.savedReport) {
      cacheSharedReport(
        queryClient,
        countryId,
        records.savedReport,
        savedReportMoved ? undefined : []
      );
      queryClient.setQueryData([...savedReportQueryKeys.record, scope, link], records.savedReport);
    }
    for (const policy of records.policies) {
      queryClient.setQueryData(v2PolicyKey(countryId, policy.id), policy);
    }
  } catch {
    // The page reads them itself.
  }
}

/**
 * Runs the flagship report pipeline for a set of provisions and
 * navigates to the report page, exposing pending/error state for the
 * triggering button. A run answers the report's link, or null when it
 * did not start; with `open: false` it answers the link without opening
 * it. A report on API v2 saved only in this browser opens at the run it
 * started, which its page path names, and so does a user-report
 * association a run reuses (`reuseExistingUserReport`) that stores
 * another run as current.
 */
export function useRunFlagshipReport() {
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const queryClient = useQueryClient();
  const currentLawId = useSelector((state: RootState) => state.metadata.currentLawId);
  const reportStore = useFlagshipReportStore();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const lastSupportedYear = useSelector(getLastSupportedYear);
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const reduxStore = useStore<RootState>();
  const resolveParameterIds = useResolveV2ParameterIds();
  const v2Client = useV2ReportClient();
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Warm the report's chart bundle while the user is reviewing the reform.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import('@/pages/flagship/Report.page').catch(() => {
        // Navigation retries the normal import if preloading fails.
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, []);

  const run = async (
    title: string,
    sourceNote: string,
    provisions: RunReportProvision[],
    reformId?: string | null,
    year?: number,
    {
      fromDraft = false,
      draftStartedAt,
      reformPolicies,
      region,
      windowYears,
      baseline,
      dynamicId,
      savedReportId,
      savedReportChanges,
      afterSavedReportMoved,
      failureMessage = () => 'Could not start the report. Try again.',
      currentLink,
      dynamics,
      reuseExistingUserReport,
      reformForNewReport,
      open = true,
      onReportLink,
    }: {
      /**
       * Answer the person's own saved report of the identical report, if
       * they have one, instead of saving another (see runFlagshipReport).
       */
      reuseExistingUserReport?: boolean;
      /** The saved reform a report saved anew goes under, in place of `reformId` (see runFlagshipReport). */
      reformForNewReport?: () => Promise<string | null>;
      /**
       * Whether the run opens the report's page. A caller that opens it
       * itself, once it has added to the report, passes false: the run
       * then answers the link and is no longer running.
       */
      open?: boolean;
      /**
       * Called with the report's link and the run its page path names
       * (`?run=`), if any, once the run has saved or found the report and
       * before it opens: for a caller that opens the report itself.
       */
      onReportLink?: (reportLink: { userReportId: string; pathRunId: string | null }) => void;
      /** A run from the draft hands the draft over: its report clears it. */
      fromDraft?: boolean;
      /** With `fromDraft`: when that draft began, so its report clears no draft started since. */
      draftStartedAt?: number;
      /**
       * The policies the caller's save of the reform (`reformId`) just
       * made, as the reform store answered them. The run reuses
       * `policyId`, the v1 policy, on API v1, and `v2PolicyId` on API v2,
       * rather than making it again; without the one its API needs (a
       * reform kept in this browser before the switch holds only a v1
       * policy), it makes it.
       */
      reformPolicies?: Pick<Reform, 'policyId' | 'v2PolicyId'>;
      /** A state or congressional district ("state/ca"); the whole country when unset. */
      region?: string;
      /** Years of budget to score alongside the report, e.g. 10. */
      windowYears?: number;
      /** A saved reform to compare with; current law when unset. */
      baseline?: RunReportBaseline;
      /**
       * The API v2 dynamic the caller's save of `dynamics` made, or the
       * saved dynamic it chose: the run names it rather than make another.
       */
      dynamicId?: string | null;
      /** A saved report to move onto this run, instead of saving a new one. */
      savedReportId?: string;
      /** What else of that saved report changes in the same write (its owner's change). */
      savedReportChanges?: SavedReportChanges;
      /**
       * What the change of that saved report still has to write once the
       * report has moved, before its page reads any of it. A failure fails
       * the run, and running again repeats both writes.
       */
      afterSavedReportMoved?: () => Promise<void>;
      /** What `error` says when the run fails. */
      failureMessage?: (error: unknown) => string;
      /** The report link the page shows: a run that answers it stays on the page. */
      currentLink?: string;
      /**
       * The dynamic parameters set for the run, kept apart from the reform's
       * changes; both sides run with them as one API v2 dynamic.
       */
      dynamics?: RunReportProvision[];
    } = {}
  ): Promise<string | null> => {
    if (isRunning) {
      return null;
    }
    if (!currentLawId) {
      setError('Model metadata is still loading — try again in a moment.');
      return null;
    }
    setIsRunning(true);
    setError(null);
    // No run asks for a year after the last one the model and data cover:
    // a window that would (a report re-run from before, say) ends on it.
    const runWindowYears =
      windowYears && windowSizeWithin(windowYears, year ?? Number(CURRENT_YEAR), lastSupportedYear);
    try {
      const created: {
        records?: FlagshipRunRecords;
        v2Records?: V2FlagshipRunRecords;
        reusedPathRunId?: string | null;
      } = {};
      const userReportId = await runFlagshipReport({
        countryId,
        title,
        sourceNote,
        provisions,
        currentLawId: Number(currentLawId),
        parameters,
        reformId,
        reformPolicyId: reformPolicies?.policyId,
        reformV2PolicyId: reformPolicies?.v2PolicyId,
        year,
        region,
        windowYears: runWindowYears,
        baseline,
        dynamics,
        dynamicId,
        // With accounts, the run's record goes through the API (the account,
        // or this browser's unauthenticated user); otherwise this browser's.
        accountReportStore: reportStore.isAccount ? reportStore.store : null,
        savedReportId,
        savedReportChanges,
        reuseExistingUserReport,
        reformForNewReport,
        // On the v2 routes the run's policies and region come from the catalog loaded on demand.
        v2: {
          catalog: selectV2Catalog(reduxStore.getState()),
          regions,
          resolveParameterIds,
          // Asked as the session's user, so API v2 records whose run it is and
          // dates it on the saved report, which a change of it keeps.
          client: v2Client,
          // Loaded only when the run makes a dynamic, at the version it runs on.
          loadDynamicParameters: () =>
            fetchModelAssumptionCatalog(
              queryClient,
              countryId,
              selectV2CatalogVersion(reduxStore.getState())
            ),
        },
        onRecordsCreated: (records) => {
          created.records = records;
        },
        onV2RecordsCreated: (records) => {
          created.v2Records = records;
        },
        onV2UserReportReused: ({ pathRunId }) => {
          created.reusedPathRunId = pathRunId;
        },
      });
      await afterSavedReportMoved?.();
      if (fromDraft) {
        markDraftRun(userReportId, draftStartedAt);
      }
      // Your reforms lists the new report at once, not when its cache goes stale.
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.statuses });
      if (savedReportId) {
        // The saved report now points at this run. Its page, open now or
        // cached from earlier, reads it afresh rather than show the old run
        // (and offer its transfer again) until a refetch returns. It keeps
        // its link, so the page may stay mounted, and its next run must not
        // wait on this one.
        void queryClient.resetQueries({ queryKey: savedReportQueryKeys.shared });
        void queryClient.resetQueries({ queryKey: savedReportQueryKeys.record });
        setIsRunning(false);
      }
      // After the resets above, which would drop the saved report put in
      // place here: its page then shows this run at once.
      if (created.records) {
        cacheRunRecords(queryClient, countryId, created.records, !!savedReportId);
      }
      if (created.v2Records) {
        cacheV2RunRecords(
          queryClient,
          countryId,
          reportStore.scope,
          userReportId,
          created.v2Records,
          !!savedReportId
        );
      }
      // The run the report's page path names: the run a report saved only
      // in this browser started, or the one API v2 answered for a reused
      // association that stores another.
      const pathRunId = created.v2Records?.pathRunId ?? created.reusedPathRunId ?? null;
      onReportLink?.({ userReportId, pathRunId });
      if (!open) {
        setIsRunning(false);
        return userReportId;
      }
      // Opened again, the page the run started from would add a second
      // history entry for itself.
      if (userReportId !== currentLink) {
        nav.push(reportLinkPath(countryId, userReportId, pathRunId));
      }
      return userReportId;
    } catch (failure) {
      setError(failureMessage(failure));
      setIsRunning(false);
      return null;
    }
  };

  return { run, isRunning, error };
}
