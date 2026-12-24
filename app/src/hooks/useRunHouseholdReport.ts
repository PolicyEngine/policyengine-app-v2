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
import { useFlagshipReportStore, useResolveV2ParameterIds } from '@/hooks/useFlagshipStores';
import { useInvalidateSavedHouseholds, useSavedHouseholdStore } from '@/hooks/useSavedHouseholds';
import { fetchModelAssumptionCatalog } from '@/hooks/useV3ModelAssumptions';
import {
  draftHousehold,
  draftYear,
  markDraftRun,
  setDraftSavedHousehold,
  type DraftReform,
} from '@/libs/draftReform';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import {
  flagshipReportQueryKeys,
  prepareV2RunRecords,
  type RunReportBaseline,
  type RunReportProvision,
} from '@/libs/flagship/runReport';
import type { Household } from '@/models/Household';
import { haveSameStoredContent } from '@/models/household/v2DocumentCodec';
import { selectV2Catalog, selectV2CatalogVersion } from '@/reducers/metadataReducer';
import type { RootState } from '@/store';
import { householdAsSent } from '@/utils/householdAsSent';

/** What "Save and run" runs as a household report, fixed when the button was pressed. */
export interface HouseholdReportRunRequest {
  /** The draft as it stood: its household, its year and its saved household. */
  draft: DraftReform;
  /** The report's name: the reform's. */
  title: string;
  /** The reform's provisions, described as they stand in the report's year. */
  provisions: RunReportProvision[];
  /** The saved reform the run saved the draft as, under which the report list shows the report. */
  reformId?: string | null;
  /** That saved reform's API v2 policy, when its save made one: the run uses it rather than make it. */
  reformV2PolicyId?: string | null;
  /** A saved reform the report compares with; current law when unset. */
  baseline?: RunReportBaseline;
  /** The run's dynamic parameters, which both sides run with. */
  dynamics?: RunReportProvision[];
  /** The API v2 dynamic the save of `dynamics` made, or the saved dynamic's: the run names it. */
  dynamicId?: string | null;
}

/** No household in the draft: Build offers "Save and run" only with one. */
class NoDraftHouseholdError extends Error {
  constructor() {
    super('The draft holds no household to run.');
    this.name = 'NoDraftHouseholdError';
  }
}

/**
 * The saved household the draft names, or null when it no longer opens:
 * deleted since (`get` answers null), saved before households moved to
 * API v2 (SavedHouseholdUnavailableError), or kept only in a browser
 * (BrowserOnlyIdError). The run then saves the household as a new one.
 * Any other failure, such as API v2 being unavailable, fails the run, so
 * that trying again does not leave the reader with two copies of an
 * unchanged household.
 */
async function savedHouseholdIfOpens(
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
 * Runs a household report from Build on API v2's routes, and opens it.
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
 * household report is submitted in the draft's year, asking for the
 * variables its page reads first. The report is saved as a household
 * report saved from its page is (saveV2HouseholdReport): with accounts a
 * user-report association with this run as current, whose ID is the
 * report's link. The draft is handed to the report, whose page clears it.
 *
 * A run answers the report's link, or null when it did not start.
 */
export function useRunHouseholdReport() {
  const nav = useAppNavigate();
  const queryClient = useQueryClient();
  const reduxStore = useStore<RootState>();
  const resolveParameterIds = useResolveV2ParameterIds();
  const reportStore = useFlagshipReportStore();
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

  const run = async ({
    draft,
    title,
    provisions,
    reformId,
    reformV2PolicyId,
    baseline,
    dynamics,
    dynamicId,
  }: HouseholdReportRunRequest): Promise<string | null> => {
    if (isRunning) {
      return null;
    }
    setIsRunning(true);
    setError(null);
    try {
      const household = draftHousehold(draft);
      if (!household) {
        throw new NoDraftHouseholdError();
      }
      const countryId = draft.countryId;
      const year = draftYear(draft);
      // The model as it stands when the run starts: read here, so the run
      // bar holding this hook doesn't draw again on every metadata change.
      const metadata = reduxStore.getState().metadata;
      const { parameters } = metadata;
      const regions = metadata.economyOptions.region;
      const sent = householdAsSent(household, metadata, String(year));
      const householdId = await storedHouseholdFor(draft, sent);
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
      const report = await submitV2HouseholdReport({
        countryId,
        householdId,
        baselinePolicyId: prepared.baselinePolicyId,
        reformPolicyId: prepared.reformPolicyId,
        dynamicId: prepared.dynamicId,
        variables: householdTabVariables(countryId, String(year), metadata),
      });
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
      });
      const link = reportLink(record);
      markDraftRun(link);
      // The report list shows the new report at once, not when its cache goes stale.
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.statuses });
      nav.push(path);
      return link;
    } catch {
      setError('Could not start the report. Try again.');
      setIsRunning(false);
      return null;
    }
  };

  return { run, isRunning, error };
}
