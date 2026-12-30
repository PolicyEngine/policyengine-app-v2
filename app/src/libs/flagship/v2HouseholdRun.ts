import type { PolicyEngineBundle } from '@/api/societyWideCalculation';
import { isAccountId } from '@/api/v2Associations';
import type {
  CalculateV2HouseholdOptions,
  V2HouseholdCalculationOutput,
} from '@/api/v2HouseholdCalculations';
import {
  completeV2HouseholdReport,
  submitV2HouseholdReport,
  V2HouseholdReportNotRunError,
  V2HouseholdReportOutOfDateError,
  waitForV2HouseholdReport,
  type V2HouseholdReportItem,
  type V2HouseholdReportSideOutput,
} from '@/api/v2HouseholdReports';
import { fetchV2Household, storeV2HouseholdBody } from '@/api/v2Households';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { isV2ApiError, type V2UserClient } from '@/api/v2UserClient';
import {
  compareHouseholds,
  plainHouseholdError,
  type FlagshipHouseholdRun,
  type HouseholdCalculationProvenance,
} from '@/libs/flagship/householdRun';
import type { Household } from '@/models/Household';
import type { V1HouseholdCreateEnvelope } from '@/models/household/v1Types';
import {
  householdDataFromV2Calculation,
  v2CreateBodyFromV1Payload,
} from '@/models/household/v2DocumentCodec';
import type { SPMProvenance, SPMSelection } from '@/types/spm';
import type { V2HouseholdItem } from '@/types/v2Households';
import { recordedBundle } from '@/utils/executionBundle';

export interface V2HouseholdRunArgs {
  /** The report's year: the household's own year, which the calculation runs in. */
  year: string;
  /** The household as it is sent (householdAsSent: a UK household with its claimant and partner roles). */
  household: Household;
  /** That household's v1 payload, which is what is stored, in the household's year. */
  payload: V1HouseholdCreateEnvelope;
  /** A v2 policy (`/v2/policies`); null for current law. */
  baselinePolicyId: string | null;
  reformPolicyId: string | null;
  /** The dynamic both sides run with: the economy report's, on its Household tab; none for the model's defaults. */
  dynamicId?: string | null;
  /** The variables the report calculates under each policy: what the Household tab reads (householdTabVariables). */
  variables: readonly string[];
}

/**
 * Whether a policy ID app v3 holds names current law on the API v2 routes,
 * where current law has no `/v2/policies` record: no ID, the model
 * catalog's current-law ID, or `V2_CURRENT_LAW_POLICY_ID`, the name an API
 * v2 report's page gives a current-law side.
 */
export function isV2CurrentLawPolicy(
  policyId: string | null | undefined,
  currentLawId: string | number
): boolean {
  return !policyId || policyId === String(currentLawId) || policyId === V2_CURRENT_LAW_POLICY_ID;
}

/**
 * The policy an API v2 household calculation names, for a policy ID app v3
 * holds: none for current law (isV2CurrentLawPolicy), and an API v2 policy
 * (`/v2/policies`) by its own ID. A policy known only by its API v1 number
 * cannot be calculated on the `/v2/` routes, so it is refused rather than
 * calculated as current law.
 */
export function v2PolicyIdFor(
  policyId: string | null | undefined,
  currentLawId: string | number
): string | null {
  if (isV2CurrentLawPolicy(policyId, currentLawId)) {
    return null;
  }
  if (isAccountId(policyId)) {
    return policyId;
  }
  throw new Error(
    `Policy ${policyId} is a v1 policy, which the v2 household calculations cannot use.`
  );
}

/**
 * A US calculation's SPM settings and receipt, as the app types them (API
 * v1 gives each as open JSON); neither for a calculation without SPM.
 */
export function spmOfV2Calculation(output: V2HouseholdCalculationOutput): {
  spmConfig?: SPMSelection;
  spmProvenance?: SPMProvenance;
} {
  return {
    ...(output.spm_config ? { spmConfig: output.spm_config as unknown as SPMSelection } : {}),
    ...(output.spm_provenance
      ? { spmProvenance: output.spm_provenance as unknown as SPMProvenance }
      : {}),
  };
}

/** One side of a household report's run: its calculated household and the versions the run used. */
export interface V2CalculatedSide {
  policyengineBundle?: PolicyEngineBundle;
  output: V2HouseholdCalculationOutput;
  policyengineVersion: string;
  countryPackageVersion: string;
}

/**
 * How one side was calculated, as v1's responses say it: the .py and
 * country package versions it ran with, and its SPM settings and receipt.
 */
function provenanceOfV2Side(side: V2CalculatedSide): HouseholdCalculationProvenance {
  const bundle = recordedBundle(side.output) ?? side.policyengineBundle;
  return {
    policyengineBundle: {
      ...bundle,
      policyengine_version: bundle?.policyengine_version ?? side.policyengineVersion,
      model_version: bundle?.model_version ?? side.countryPackageVersion,
    },
    ...spmOfV2Calculation(side.output),
  };
}

/**
 * A v2 household failure in plain words, as the v1 run gives them: a
 * request that never reached API v1, and a calculation that took too long;
 * any other failure keeps its message. The /v2/ clients report a request
 * that got no answer as status 0, so a TypeError here comes from reading
 * an answer and keeps its own reason, unlike on the v1 routes.
 */
export function plainV2HouseholdError(error: unknown): Error {
  if (isV2ApiError(error, 0)) {
    return new Error('Could not reach PolicyEngine. Check your connection.', { cause: error });
  }
  if (error instanceof TypeError) {
    return error;
  }
  return plainHouseholdError(error);
}

/**
 * The run of a household already stored, from its calculated household
 * under the baseline and the reform (the same side when they are one
 * policy), in the v1 names its stored records give.
 */
export function householdRunFromV2Sides(
  stored: V2HouseholdItem,
  year: string,
  baseline: V2CalculatedSide,
  reform: V2CalculatedSide
): FlagshipHouseholdRun {
  const readCalculated = (side: V2CalculatedSide) =>
    householdDataFromV2Calculation(stored.country_id, stored.household_data, side.output.household);
  const baselineData = readCalculated(baseline);
  const reformData = reform === baseline ? baselineData : readCalculated(reform);
  return {
    householdId: stored.id,
    baseline: baselineData,
    reform: reformData,
    provenance: {
      baseline: provenanceOfV2Side(baseline),
      reform: provenanceOfV2Side(reform),
    },
    ...compareHouseholds(baselineData, reformData, year, stored.country_id),
  };
}

/**
 * A succeeded household report as app v3's household run: each side's
 * calculated household in the v1 names of the stored household it
 * calculated, what the reform changes, how each side was calculated, and
 * the report and run it is.
 */
export function householdRunFromV2Report(
  item: V2HouseholdReportItem,
  stored: V2HouseholdItem
): FlagshipHouseholdRun {
  if (!item.run || !item.result) {
    throw new V2HouseholdReportNotRunError();
  }
  const { run } = item;
  const side = (output: V2HouseholdReportSideOutput): V2CalculatedSide => ({
    output,
    policyengineBundle: recordedBundle(item.result, run, item),
    policyengineVersion: run.policyengine_version,
    countryPackageVersion: run.country_package_version,
  });
  const baseline = side(item.result.baseline);
  const reform = item.result.reform ? side(item.result.reform) : baseline;
  const year = String(item.year ?? stored.default_year);
  return {
    ...householdRunFromV2Sides(stored, year, baseline, reform),
    report: { reportId: item.id, runId: run.id },
  };
}

/** The household report and the run of it that a household run created or joined. */
export interface V2HouseholdReportRun {
  reportId: string;
  runId: string;
}

/**
 * Where a household's report comes from when it is not `POST /v2/reports`
 * (submitV2HouseholdReport): the report and the run of it to read, the
 * run null when the report has none yet.
 */
export interface PlacedV2HouseholdReport {
  reportId: string;
  runId: string | null;
}

/** Creates a stored household's report in place of `POST /v2/reports` (V2HouseholdRunOptions.placeReport). */
export type PlaceV2HouseholdReport = (stored: V2HouseholdItem) => Promise<PlacedV2HouseholdReport>;

/** How the run waits for its report, the client the household is stored with, and who hears of each step. */
export interface V2HouseholdRunOptions extends CalculateV2HouseholdOptions {
  householdClient?: V2UserClient;
  /** Called with the stored household once it is stored, before its report is created. */
  onStored?: (stored: V2HouseholdItem) => void;
  /**
   * Called with the report and its run once the report is created, before
   * the run finishes: what a variation of the run (a stored extra
   * calculation) names, so it can start beside the run.
   */
  onReportCreated?: (report: V2HouseholdReportRun) => void;
  /**
   * Creates the household's report in place of `POST /v2/reports`, once
   * the household is stored: how a saved economy report's owner adds a
   * household to it (`POST /v2/user-reports/{id}/households`), where API
   * v2 creates or joins the report under the economy report's policies and
   * dynamic. The run's own policies and dynamic are then not sent.
   */
  placeReport?: PlaceV2HouseholdReport;
}

/**
 * A household run for app v3 on API v2: the household is stored
 * (`POST /v2/households`), then one household report (`POST /v2/reports`)
 * calculates it under the baseline and the reform in its default year,
 * and its run is read until it finishes. An identical earlier request's
 * run is joined, so a household someone already calculated under these
 * policies answers at once. The result is the one the v1 run gives
 * (`runFlagshipHouseholdPayload`): the calculated households in their v1
 * names, what the reform changes and how each was calculated, with the
 * report and run it is, which saving stores.
 */
export async function runV2FlagshipHousehold(
  {
    year,
    household,
    payload,
    baselinePolicyId,
    reformPolicyId,
    dynamicId,
    variables,
  }: V2HouseholdRunArgs,
  {
    householdClient,
    onStored,
    onReportCreated,
    placeReport,
    ...options
  }: V2HouseholdRunOptions = {}
): Promise<FlagshipHouseholdRun> {
  if (household.year !== null && String(household.year) !== year) {
    throw new Error(`The household is set up for ${household.year}, not ${year}.`);
  }
  try {
    const stored = await storeV2HouseholdBody(
      v2CreateBodyFromV1Payload(payload, household.year),
      householdClient
    );
    onStored?.(stored);
    const placed: PlacedV2HouseholdReport = placeReport
      ? await placeReport(stored)
      : await submitV2HouseholdReport(
          {
            countryId: stored.country_id,
            householdId: stored.id,
            baselinePolicyId,
            reformPolicyId,
            ...(dynamicId ? { dynamicId } : {}),
            variables,
          },
          options.client
        ).then((created) => ({ reportId: created.id, runId: created.run?.id ?? null }));
    if (placed.runId) {
      onReportCreated?.({ reportId: placed.reportId, runId: placed.runId });
    }
    const report = await waitForV2HouseholdReport(
      stored.country_id,
      placed.reportId,
      placed.runId,
      options
    );
    // A joined run may have calculated fewer variables than the tab reads.
    // A saved report's link may name a run on older versions, read as the
    // opening of a listed household reads it (completedAsCalculated).
    const completed = placeReport
      ? await completedAsCalculated(report, variables, options)
      : await completeV2HouseholdReport(report, variables, options);
    return householdRunFromV2Report(completed, stored);
  } catch (error) {
    throw plainV2HouseholdError(error);
  }
}

/**
 * A succeeded household report with the variables the tab reads, as
 * completeV2HouseholdReport completes it; one whose run is on older
 * versions, so that the variables it lacks can't be calculated for it, as
 * it was calculated, the variables it lacks read as missing.
 */
async function completedAsCalculated(
  report: V2HouseholdReportItem,
  variables: readonly string[],
  options: CalculateV2HouseholdOptions
): Promise<V2HouseholdReportItem> {
  try {
    return await completeV2HouseholdReport(report, variables, options);
  } catch (error) {
    if (error instanceof V2HouseholdReportOutOfDateError) {
      return error.report;
    }
    throw error;
  }
}

/** A household report already created, and the stored household it calculates. */
export interface V2HouseholdReportReadArgs {
  countryId: string;
  /** The stored household (`/v2/households`) the report calculates. */
  householdId: string;
  reportId: string;
  /** The run to read; null for the one API v2 chooses. */
  runId: string | null;
  /** The variables the Household tab reads (householdTabVariables). */
  variables: readonly string[];
  /** The stored household, when the caller has it already: it is not read again. */
  stored?: V2HouseholdItem;
}

/**
 * A household report already created, read as a household run: how the
 * Household tab opens a household saved on its report, or listed on its
 * shared link. The run is read until it finishes and, when it lacks a
 * variable the tab reads, calculated for it; a run on older versions than
 * API v2 runs now keeps what it holds, as a saved household report's page
 * shows it, and the tab reads what it lacks as missing.
 */
export async function readV2FlagshipHousehold(
  { countryId, householdId, reportId, runId, variables, stored: known }: V2HouseholdReportReadArgs,
  { householdClient, onStored, onReportCreated, ...options }: V2HouseholdRunOptions = {}
): Promise<FlagshipHouseholdRun> {
  try {
    const stored = known ?? (await fetchV2Household(countryId, householdId, householdClient));
    onStored?.(stored);
    if (runId) {
      onReportCreated?.({ reportId, runId });
    }
    const report = await waitForV2HouseholdReport(countryId, reportId, runId, options);
    const completed = await completedAsCalculated(report, variables, options);
    return householdRunFromV2Report(completed, stored);
  } catch (error) {
    throw plainV2HouseholdError(error);
  }
}
