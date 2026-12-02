import { isAccountId } from '@/api/v2Associations';
import {
  calculateV2Household,
  type CalculateV2HouseholdOptions,
  type V2HouseholdCalculationOutput,
  type V2SucceededHouseholdCalculation,
} from '@/api/v2HouseholdCalculations';
import { storeV2HouseholdBody } from '@/api/v2Households';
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
  /** The variables calculated under each policy: what the Household tab reads (householdTabVariables). */
  variables: readonly string[];
}

/**
 * The policy a v2 household calculation names, for a policy ID v3 holds:
 * none for current law (no ID, or the model catalog's current-law ID), and
 * a v2 policy (`/v2/policies`) by its own ID. A policy known only by its v1
 * number cannot be calculated on the `/v2/` routes, so it is refused rather
 * than calculated as current law.
 */
export function v2PolicyIdFor(
  policyId: string | null | undefined,
  currentLawId: string | number
): string | null {
  if (!policyId || policyId === String(currentLawId)) {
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

/**
 * One policy's calculated household and the versions it was calculated
 * with: a household calculation's, or one side of a household report's run.
 */
export interface V2CalculatedSide {
  output: V2HouseholdCalculationOutput;
  policyengineVersion: string;
  countryPackageVersion: string;
}

/** A succeeded household calculation as one policy's calculated household. */
export function calculatedSideOfV2Calculation(
  calculation: V2SucceededHouseholdCalculation
): V2CalculatedSide {
  return {
    output: calculation.result,
    policyengineVersion: calculation.policyengine_version,
    countryPackageVersion: calculation.country_package_version,
  };
}

/**
 * How a calculation was made, as v1's responses say it: the .py and
 * country package versions it ran with, and its SPM settings and receipt.
 */
export function provenanceOfV2Calculation(
  calculation: V2SucceededHouseholdCalculation
): HouseholdCalculationProvenance {
  return provenanceOfV2Side(calculatedSideOfV2Calculation(calculation));
}

function provenanceOfV2Side(side: V2CalculatedSide): HouseholdCalculationProvenance {
  return {
    policyengineBundle: {
      policyengine_version: side.policyengineVersion,
      model_version: side.countryPackageVersion,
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
 * The run of a household already stored, as v1's run gives it, from its
 * calculations under the baseline and the reform (the same calculation
 * when they are one policy).
 */
export function householdRunFromV2Calculations(
  stored: V2HouseholdItem,
  year: string,
  baseline: V2SucceededHouseholdCalculation,
  reform: V2SucceededHouseholdCalculation
): FlagshipHouseholdRun {
  const baselineSide = calculatedSideOfV2Calculation(baseline);
  return householdRunFromV2Sides(
    stored,
    year,
    baselineSide,
    reform === baseline ? baselineSide : calculatedSideOfV2Calculation(reform)
  );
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

/** How the run waits for its calculations, the client the household is stored with, and who hears it is stored. */
export interface V2HouseholdRunOptions extends CalculateV2HouseholdOptions {
  householdClient?: V2UserClient;
  /** Called with the stored household once it is stored, before it is calculated. */
  onStored?: (stored: V2HouseholdItem) => void;
}

/**
 * A household run for v3 on API v1's `/v2/` routes: the household is
 * stored (`POST /v2/households`), then calculated under the baseline and
 * the reform at once (`/v2/household-calculations`), each with only the
 * variables it is given, for the household's default year. The result is
 * the one the v1 run
 * gives (`runFlagshipHouseholdPayload`): the calculated households in
 * their v1 names, what the reform changes, and how each was calculated.
 */
export async function runV2FlagshipHousehold(
  { year, household, payload, baselinePolicyId, reformPolicyId, variables }: V2HouseholdRunArgs,
  { householdClient, onStored, ...options }: V2HouseholdRunOptions = {}
): Promise<FlagshipHouseholdRun> {
  if (household.year !== null && String(household.year) !== year) {
    throw new Error(`The household is set up for ${household.year}, not ${year}.`);
  }
  // Both calculations wait on one signal: when either fails, or the caller
  // stops waiting, the other stops being read (it still runs on the service).
  const stopWaiting = new AbortController();
  const stopWithCaller = () => stopWaiting.abort(options.signal?.reason);
  if (options.signal?.aborted) {
    stopWithCaller();
  }
  options.signal?.addEventListener('abort', stopWithCaller, { once: true });
  try {
    const stored = await storeV2HouseholdBody(
      v2CreateBodyFromV1Payload(payload, household.year),
      householdClient
    );
    onStored?.(stored);
    const calculate = (policyId: string | null) =>
      calculateV2Household(
        {
          countryId: stored.country_id,
          householdId: stored.id,
          policyId,
          variables,
        },
        { ...options, signal: stopWaiting.signal }
      ).catch((error: unknown) => {
        stopWaiting.abort();
        throw error;
      });
    const [baseline, reform] = await Promise.all([
      calculate(baselinePolicyId),
      baselinePolicyId === reformPolicyId ? null : calculate(reformPolicyId),
    ]);
    return householdRunFromV2Calculations(stored, year, baseline, reform ?? baseline);
  } catch (error) {
    throw plainV2HouseholdError(error);
  } finally {
    options.signal?.removeEventListener('abort', stopWithCaller);
  }
}
