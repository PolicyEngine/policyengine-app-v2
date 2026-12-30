import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStore } from 'react-redux';
import { reportLink } from '@/api/flagshipReportStore';
import {
  SavedHouseholdUnavailableError,
  type SavedHousehold,
  type SavedHouseholdStore,
} from '@/api/savedHouseholdStore';
import { BrowserOnlyIdError } from '@/api/v2Associations';
import { saveV2HouseholdReport, submitV2HouseholdReport } from '@/api/v2HouseholdReports';
import { storeV2Household } from '@/api/v2Households';
import { useAppNavigate } from '@/contexts/NavigationContext';
import {
  savedReportQueryKeys,
  useFlagshipReportStore,
  useResolveV2ParameterIds,
} from '@/hooks/useFlagshipStores';
import { cacheV2RunRecords } from '@/hooks/useRunFlagshipReport';
import { useInvalidateSavedHouseholds, useSavedHouseholdStore } from '@/hooks/useSavedHouseholds';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import { fetchModelAssumptionCatalog } from '@/hooks/useV3ModelAssumptions';
import {
  draftHousehold,
  draftYear,
  markDraftRun,
  setDraftSavedHousehold,
  type DraftReform,
} from '@/libs/draftReform';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import { reportGrowthSettingsOf } from '@/libs/flagship/reportGrowthSettings';
import { savedReportSessionKey, sessionPageReruns } from '@/libs/flagship/reportPageSession';
import {
  flagshipReportQueryKeys,
  forgetAccountReportMetaOf,
  prepareV2RunRecords,
  type RunReportBaseline,
  type RunReportProvision,
  type SavedReportChanges,
} from '@/libs/flagship/runReport';
import type { Household } from '@/models/Household';
import { haveSameStoredContent } from '@/models/household/v2DocumentCodec';
import { selectV2Catalog, selectV2CatalogVersion } from '@/reducers/metadataReducer';
import type { RootState } from '@/store';
import { householdAsSent } from '@/utils/householdAsSent';

/**
 * What a household report runs on: Build's draft, or a saved household
 * from its own page. Only a draft's run can move a saved report onto it.
 */
type HouseholdReportSubject =
  | {
      /** The draft as it stood: its household, its year and its saved household. */
      draft: DraftReform;
      savedHousehold?: never;
      year?: never;
      /** A saved report to move onto this run, instead of saving a new one. */
      savedReportId?: string;
      /** What else of that saved report changes in the same write (its owner's change). */
      savedReportChanges?: SavedReportChanges;
      /**
       * What the change of that saved report still has to write once the
       * report has moved, before its page opens. A failure fails the run, and
       * running again repeats both writes.
       */
      afterSavedReportMoved?: () => Promise<void>;
    }
  | {
      draft?: never;
      /**
       * A saved household, run on its household as it is stored: nothing of
       * it is saved or stored again, and Build's draft is left alone. The
       * run always makes a new report.
       */
      savedHousehold: SavedHousehold;
      /** The report's year: the one its inputs are stored for. */
      year: number;
      savedReportId?: never;
      savedReportChanges?: never;
      afterSavedReportMoved?: never;
    };

/** What a household report runs, fixed when the button was pressed. */
export type HouseholdReportRunRequest = HouseholdReportSubject & {
  /** The report's name: the reform's, or current law's for a run of current law alone. */
  title: string;
  /** The reform's provisions, described as they stand in the report's year; none runs current law alone. */
  provisions: RunReportProvision[];
  /** The saved reform the report runs (the one Build saved the draft as), under which the report list shows the report. */
  reformId?: string | null;
  /** That saved reform's API v2 policy, when its save made one: the run uses it rather than make it. */
  reformV2PolicyId?: string | null;
  /** A saved reform the report compares with; current law when unset. */
  baseline?: RunReportBaseline;
  /** The run's dynamic parameters, which both sides run with. */
  dynamics?: RunReportProvision[];
  /** The API v2 dynamic the save of `dynamics` made, or the saved dynamic's: the run names it. */
  dynamicId?: string | null;
  /** What `error` says when the run fails. */
  failureMessage?: (error: unknown) => string;
};

/**
 * No provisions, for a saved reform: the run would be current law's, filed
 * under that reform. A society-wide run refuses it too (runFlagshipReport).
 */
class NothingToRunError extends Error {
  constructor() {
    super('The saved reform has no provisions to run.');
    this.name = 'NothingToRunError';
  }
}

/** No household in the draft: Build offers its report buttons only with one. */
class NoDraftHouseholdError extends Error {
  constructor() {
    super('The draft holds no household to run.');
    this.name = 'NoDraftHouseholdError';
  }
}

/**
 * The saved household the draft names (or a new household's page last
 * saved), or null when it no longer opens:
 * deleted since (`get` answers null), saved before households moved to
 * API v2 (SavedHouseholdUnavailableError), or kept only in a browser
 * (BrowserOnlyIdError). The run then saves the household as a new one.
 * Any other failure, such as API v2 being unavailable, fails the run, so
 * that trying again does not leave the reader with two copies of an
 * unchanged household.
 */
export async function savedHouseholdIfOpens(
  store: SavedHouseholdStore,
  savedHouseholdId: string
): Promise<SavedHousehold | null> {
  try {
    return await store.get(savedHouseholdId);
  } catch (error) {
    if (error instanceof SavedHouseholdUnavailableError || error instanceof BrowserOnlyIdError) {
      return null;
    }
    throw error;
  }
}

/**
 * Runs a household report on API v2's routes, and opens it: from Build, on
 * the draft's household, or from a saved household's own page, on that
 * household as it is stored (see `HouseholdReportSubject`), where nothing
 * but the report is saved and Build's draft is left alone.
 *
 * The draft's household is sent as every app v3 household is sent
 * (householdAsSent). With accounts it is kept as a saved household: the
 * saved household the draft names is used as it is when the household
 * still holds its content, and otherwise the household is saved as a new
 * one under the draft's household name (the first stays as it was); the
 * draft then names the new one, so trying again does not save another.
 * Without accounts it is only stored (`POST /v2/households`).
 *
 * The reform's policy, the compared reform's and the dynamic are made as
 * an economy report's run makes them (prepareV2RunRecords), and the
 * household report is submitted in the draft's year, or a saved household's
 * in the year the request names, asking for the variables its page reads
 * first. The report is saved as a household report saved from its page is
 * (saveV2HouseholdReport): with accounts a user-report association with
 * this run as current, whose ID is the report's link. A draft is handed to
 * the report, whose page clears it. With `savedReportId`, which only a
 * draft's run names, the saved report it names is moved onto this run
 * instead. With accounts it keeps its link, whose page opens on the moved
 * report; without them the link names the new report and its run.
 *
 * A run answers the report's link, or null when it did not start.
 */
export function useRunHouseholdReport() {
  const nav = useAppNavigate();
  const queryClient = useQueryClient();
  const reduxStore = useStore<RootState>();
  const resolveParameterIds = useResolveV2ParameterIds();
  const reportStore = useFlagshipReportStore();
  // Asked as the session's user, so API v2 dates the saved report by the run.
  const reportClient = useV2ReportClient();
  const savedHouseholds = useSavedHouseholdStore();
  const invalidateSavedHouseholds = useInvalidateSavedHouseholds();
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** The stored household (`/v2/households`) the report runs on, saving it with accounts. */
  const storedHouseholdFor = async (draft: DraftReform, sent: Household): Promise<string> => {
    const store = savedHouseholds.store;
    if (!store) {
      return (await storeV2Household(sent)).id;
    }
    const savedHouseholdId = draft.population.savedHouseholdId;
    if (savedHouseholdId) {
      const saved = await savedHouseholdIfOpens(store, savedHouseholdId);
      if (saved && haveSameStoredContent(sent, saved.household)) {
        // A household changed and changed back is the saved one again.
        setDraftSavedHousehold(saved.id, draft);
        return saved.householdId;
      }
    }
    const saved = await store.save({
      household: sent,
      label: draft.population.householdName ?? '',
    });
    setDraftSavedHousehold(saved.id, draft);
    void invalidateSavedHouseholds();
    return saved.householdId;
  };

  /**
   * The country, year and stored household (`/v2/households`) the report
   * runs on: a saved household's own, or the draft's, stored first.
   */
  const subjectOf = async (
    request: HouseholdReportRunRequest,
    metadata: RootState['metadata']
  ): Promise<{ countryId: DraftReform['countryId']; year: number; householdId: string }> => {
    if (request.savedHousehold) {
      const { countryId, householdId } = request.savedHousehold;
      return { countryId, year: request.year, householdId };
    }
    const { draft } = request;
    const household = draftHousehold(draft);
    if (!household) {
      throw new NoDraftHouseholdError();
    }
    const year = draftYear(draft);
    const sent = householdAsSent(household, metadata, String(year));
    return {
      countryId: draft.countryId,
      year,
      householdId: await storedHouseholdFor(draft, sent),
    };
  };

  const run = async (request: HouseholdReportRunRequest): Promise<string | null> => {
    const {
      draft,
      title,
      provisions,
      reformId,
      reformV2PolicyId,
      baseline,
      dynamics,
      dynamicId,
      savedReportId,
      savedReportChanges,
      afterSavedReportMoved,
      failureMessage = () => 'Could not start the report. Try again.',
    } = request;
    if (isRunning) {
      return null;
    }
    setIsRunning(true);
    setError(null);
    try {
      // The model as it stands when the run starts: read here, so the run
      // bar holding this hook doesn't draw again on every metadata change.
      const metadata = reduxStore.getState().metadata;
      const { parameters } = metadata;
      const regions = metadata.economyOptions.region;
      if (provisions.length === 0 && reformId) {
        throw new NothingToRunError();
      }
      const { countryId, year, householdId } = await subjectOf(request, metadata);
      const prepared = await prepareV2RunRecords(
        {
          countryId,
          provisions,
          year,
          baseline,
          dynamics,
          dynamicId,
          parameters,
          reformV2PolicyId,
        },
        {
          catalog: selectV2Catalog(reduxStore.getState()),
          regions,
          resolveParameterIds,
          // Loaded only when the run makes a dynamic, at the version it runs on.
          loadDynamicParameters: () =>
            fetchModelAssumptionCatalog(
              queryClient,
              countryId,
              selectV2CatalogVersion(reduxStore.getState())
            ),
        }
      );
      const report = await submitV2HouseholdReport(
        {
          countryId,
          householdId,
          baselinePolicyId: prepared.baselinePolicyId,
          reformPolicyId: prepared.reformPolicyId,
          dynamicId: prepared.dynamicId,
          variables: householdTabVariables(countryId, String(year), metadata),
        },
        reportClient
      );
      // API v2 answers a submission with the run it started, or the run of
      // the same report it joined: the run the saved report shows.
      const runId = report.run?.id;
      if (!runId) {
        throw new Error('API v2 answered the report without a run to show.');
      }
      const { record, path } = await saveV2HouseholdReport(reportStore.store, {
        countryId,
        year: String(year),
        report: { reportId: report.id, runId },
        name: title,
        reformId: reformId ?? null,
        baselineReformId: prepared.comparison?.reformId ?? null,
        growthSettings: reportGrowthSettingsOf(provisions),
        savedReportId,
        savedReportChanges,
      });
      const link = reportLink(record);
      // The report list shows the report at once, not when its cache goes stale.
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.statuses });
      if (savedReportId) {
        // It names this report now: a re-run its page kept of it, from a time
        // it named it earlier, is not this run's, and neither are the details
        // kept of an earlier society-wide run.
        sessionPageReruns.forget(savedReportSessionKey({ id: savedReportId, reportId: report.id }));
        forgetAccountReportMetaOf(link);
        // With accounts the link stays, so what its page read of the earlier
        // report is dropped, and the saved report as it is now is put in its
        // place: before what is left to write, as the report has moved
        // whether or not that succeeds.
        void queryClient.resetQueries({ queryKey: savedReportQueryKeys.shared });
        void queryClient.resetQueries({ queryKey: savedReportQueryKeys.record });
        cacheV2RunRecords(
          queryClient,
          countryId,
          reportStore.scope,
          link,
          {
            savedReport: reportStore.isAccount ? record : null,
            policies: prepared.policies,
            pathRunId: reportStore.isAccount ? null : runId,
          },
          true
        );
      }
      await afterSavedReportMoved?.();
      // The report's page clears the draft it was run from; a saved household's run had none.
      if (draft) {
        markDraftRun(link, draft.startedAt);
      }
      if (savedReportId) {
        setIsRunning(false);
      }
      nav.push(path);
      return link;
    } catch (failure) {
      setError(failureMessage(failure));
      setIsRunning(false);
      return null;
    }
  };

  return { run, isRunning, error };
}
