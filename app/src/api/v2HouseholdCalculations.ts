import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import {
  pollUntilFinished,
  readRetryingTransientFailures,
  type PollOptions,
} from '@/api/v2Polling';

/**
 * Households calculated on API v1's `/v2/` routes: a household stored on
 * `/v2/households` (see api/v2Households) is calculated under a stored
 * policy, or current law, for its default year
 * (`POST /v2/household-calculations`), and the calculation is read
 * (`GET /v2/household-calculations/{calculation_id}`) until it has
 * succeeded or failed.
 */

type Schemas = components['schemas'];

export type V2HouseholdCalculationItem = Schemas['HouseholdCalculationItem'];
export type V2SubmittedHouseholdCalculation = Schemas['HouseholdCalculationSubmittedItem'];
export type V2HouseholdCalculationAxis = Schemas['HouseholdCalculationAxis'];
/** A succeeded calculation's household, warnings, and SPM settings and receipt. */
export type V2HouseholdCalculationOutput = Schemas['HouseholdCalculationOutputItem'];

/** A calculation that succeeded: its output, and the .py and country package versions it ran with. */
export type V2SucceededHouseholdCalculation = V2HouseholdCalculationItem & {
  status: 'succeeded';
  result: V2HouseholdCalculationOutput;
};

export interface V2HouseholdCalculationRequest {
  countryId: string;
  /** The stored household (`/v2/households`). */
  householdId: string;
  /** A stored policy (`/v2/policies`); null for current law. */
  policyId: string | null;
  /** Inputs to vary across points, as the variation charts ask. */
  axes?: V2HouseholdCalculationAxis[][];
  /**
   * The variables to calculate, each for every person or group of its
   * entity that has no value of its own; only these are calculated. None
   * when absent: the household comes back with its stored values.
   */
  variables?: readonly string[];
  /**
   * What happens to listed variables the model API v2 runs lacks: dropped,
   * and the calculation submitted again without them (the default), or the
   * refusal kept, for a calculation that is only worth running with them.
   */
  unknownVariables?: 'drop' | 'refuse';
}

/** A calculation the simulation service ran and could not finish, with its reason. */
export class V2HouseholdCalculationFailedError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'V2HouseholdCalculationFailedError';
    this.code = code;
  }
}

type CalculationStatus = V2HouseholdCalculationItem['status'];

function hasFinished(status: CalculationStatus): boolean {
  return status === 'succeeded' || status === 'failed';
}

/**
 * The variables API v1 refused as ones the model it runs lacks (422
 * `unknown_variables`); null for an answer that is not that refusal, or no
 * answer.
 */
export async function unknownVariablesOf(
  submission: Promise<{ error?: unknown; response: Response }>
): Promise<string[] | null> {
  try {
    const { error, response } = await submission;
    if (response.status !== 422 || !error || typeof error !== 'object') {
      return null;
    }
    const refusal = error as { code?: unknown; unknown_variables?: unknown };
    return refusal.code === 'unknown_variables' && Array.isArray(refusal.unknown_variables)
      ? refusal.unknown_variables.filter((name): name is string => typeof name === 'string')
      : null;
  } catch {
    return null;
  }
}

/**
 * The listed variables without those API v2 refused as ones its model
 * lacks, when some of the list are left to submit again; null when there
 * was no such refusal, none of the list was refused, or nothing is left.
 */
export function withoutUnknownVariables(
  listed: readonly string[],
  unknown: readonly string[] | null
): string[] | null {
  if (!unknown?.length) {
    return null;
  }
  const known = listed.filter((name) => !unknown.includes(name));
  return known.length > 0 && known.length < listed.length ? known : null;
}

/**
 * Submits a calculation. A page whose model catalog is older than the model
 * API v2 runs may list variables that model no longer has: API v1 refuses
 * them, so, unless the request keeps the refusal (`unknownVariables`), they
 * are dropped and the calculation is submitted again, and the page reads
 * them as missing, as it would on API v1.
 */
export async function submitV2HouseholdCalculation(
  request: V2HouseholdCalculationRequest,
  client: PublicApiClient = createPublicApiClient(),
  signal?: AbortSignal
): Promise<V2SubmittedHouseholdCalculation> {
  const submit = (variables: readonly string[] | undefined) =>
    client.POST('/v2/household-calculations', {
      signal,
      body: {
        country_id: publicApiCountryId(request.countryId),
        household_id: request.householdId,
        policy_id: request.policyId,
        ...(request.axes ? { axes: request.axes } : {}),
        ...(variables ? { variables: [...variables] } : {}),
        // Only the variables listed, never every one the household lacks.
        add_missing_variables: false,
      },
    });
  const listed = request.variables;
  const firstSubmission = submit(listed);
  const unknown =
    listed && request.unknownVariables !== 'refuse'
      ? await unknownVariablesOf(firstSubmission)
      : null;
  const submission =
    listed && unknown && unknown.length > 0
      ? submit(listed.filter((name) => !unknown.includes(name)))
      : firstSubmission;
  const result = await requireResult(submission);
  return result.item;
}

export async function fetchV2HouseholdCalculation(
  calculationId: string,
  client: PublicApiClient = createPublicApiClient(),
  signal?: AbortSignal
): Promise<V2HouseholdCalculationItem> {
  const result = await requireResult(
    client.GET('/v2/household-calculations/{calculation_id}', {
      signal,
      params: { path: { calculation_id: calculationId } },
    })
  );
  return result.item;
}

/** How a calculation is waited for (see `pollUntilFinished`), and the client it is sent with. */
export interface CalculateV2HouseholdOptions extends PollOptions {
  client?: PublicApiClient;
}

/**
 * Submits a calculation and reads it until it has succeeded, returning it
 * with its output, or failed, rejecting with its reason. The submission
 * answers with the calculation's state alone, so a calculation that has
 * already finished (API v1 may answer one it holds) is read once at once.
 * API v1's refusals reject with its status and message: 404 for a
 * household or policy the country lacks, 422 for a country without
 * household calculations, a household without a default year or a policy
 * the catalog version cannot apply, and 503 when the simulation service is
 * unavailable. Listed variables the model lacks are dropped, unless the
 * request keeps that refusal (see submitV2HouseholdCalculation).
 */
export async function calculateV2Household(
  request: V2HouseholdCalculationRequest,
  { client = createPublicApiClient(), ...pollOptions }: CalculateV2HouseholdOptions = {}
): Promise<V2SucceededHouseholdCalculation> {
  let calculationId = '';
  const read = (signal?: AbortSignal) => fetchV2HouseholdCalculation(calculationId, client, signal);
  const calculation = await pollUntilFinished<V2HouseholdCalculationItem | null>({
    first: async (signal) => {
      const submitted = await submitV2HouseholdCalculation(request, client, signal);
      calculationId = submitted.calculation_id;
      // Not yet read: the submission's answer has no result.
      return hasFinished(submitted.status)
        ? readRetryingTransientFailures(read, { ...pollOptions, signal })
        : null;
    },
    read,
    isFinished: (answer) => answer !== null && hasFinished(answer.status),
    timeoutMessage: 'The household calculation timed out.',
    ...pollOptions,
  });
  if (!calculation || calculation.status !== 'succeeded' || !calculation.result) {
    throw new V2HouseholdCalculationFailedError(
      calculation?.error?.message || 'The household calculation failed.',
      calculation?.error?.code ?? null
    );
  }
  return calculation as V2SucceededHouseholdCalculation;
}
