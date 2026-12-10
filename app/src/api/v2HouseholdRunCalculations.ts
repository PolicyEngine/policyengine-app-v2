import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import {
  unknownVariablesOf,
  withoutUnknownVariables,
  type CalculateV2HouseholdOptions,
} from '@/api/v2HouseholdCalculations';
import { pollUntilFinished } from '@/api/v2Polling';

/**
 * Stored extra calculations of a household report's run (API v2,
 * D2 · 3c): what a view needs beyond the variables the run itself
 * calculated, such as the earnings variation (axes) or one more variable.
 * API v2 keeps one per side of the run, so a request with the same
 * variables and axes finds the one already stored, or joins the one under
 * way, and a calculation that failed is started again. It runs only for a
 * run that hasn't failed, on the current versions: a failed or older run
 * answers 409, and the report must be re-run first.
 */

type Schemas = components['schemas'];

export type V2HouseholdRunCalculationItem = Schemas['HouseholdRunCalculationItem'];
export type V2HouseholdRunCalculationAxis = Schemas['HouseholdCalculationAxis'];

export interface V2HouseholdRunCalculationRequest {
  countryId: string;
  /** The household report and the run of it whose sides are calculated. */
  reportId: string;
  runId: string;
  /** The variables to calculate at each point. */
  variables: readonly string[];
  /**
   * What happens to listed variables the model API v2 runs lacks: dropped,
   * and the calculations requested again without them (the default), or
   * the refusal kept, for a calculation that is only worth running with
   * them, such as a variable picked to chart.
   */
  unknownVariables?: 'drop' | 'refuse';
  /** The inputs to vary across points; null for the household as entered. */
  axes: V2HouseholdRunCalculationAxis[][] | null;
}

/** Each side's calculation once it has succeeded; no reform side for a report of the baseline alone. */
export interface V2HouseholdRunSides {
  baseline: V2HouseholdRunCalculationItem;
  reform: V2HouseholdRunCalculationItem | null;
}

/** An extra calculation that failed: the side it calculated, and its reason, as API v2 gives it. */
export class V2HouseholdRunCalculationFailedError extends Error {
  readonly side: 'baseline' | 'reform';

  constructor(side: 'baseline' | 'reform', message: string | null) {
    super(message || 'The calculation failed.');
    this.name = 'V2HouseholdRunCalculationFailedError';
    this.side = side;
  }
}

/**
 * Every variable an extra calculation listed is one the model API v2 runs
 * lacks (422 `unknown_variables`), so nothing is left to calculate.
 */
export class V2HouseholdRunVariablesUnknownError extends Error {
  readonly variables: string[];

  constructor(variables: string[]) {
    super(`The model has none of the variables asked for: ${variables.join(', ')}.`);
    this.name = 'V2HouseholdRunVariablesUnknownError';
    this.variables = variables;
  }
}

const hasFinished = ({ status }: V2HouseholdRunCalculationItem) =>
  status === 'succeeded' || status === 'failed';

/**
 * Finds or starts each side's extra calculation. Variables the model API
 * v2 runs lacks are refused (422 `unknown_variables`): unless the request
 * keeps the refusal, they are dropped and the calculations requested
 * again, and the page reads them as missing; a list of none but those
 * rejects with V2HouseholdRunVariablesUnknownError.
 */
async function requestSides(
  {
    countryId,
    reportId,
    runId,
    variables,
    axes,
    unknownVariables,
  }: V2HouseholdRunCalculationRequest,
  client: PublicApiClient,
  signal?: AbortSignal
) {
  const submit = (listed: readonly string[]) =>
    client.POST('/v2/reports/{report_id}/runs/{run_id}/household-calculations', {
      signal,
      params: {
        path: { report_id: reportId, run_id: runId },
        query: { country_id: publicApiCountryId(countryId) },
      },
      body: { variables: [...listed], axes },
    });
  const firstSubmission = submit(variables);
  if (unknownVariables === 'refuse') {
    return requireResult(firstSubmission);
  }
  const unknown = await unknownVariablesOf(firstSubmission);
  if (unknown?.length && variables.every((name) => unknown.includes(name))) {
    throw new V2HouseholdRunVariablesUnknownError(unknown);
  }
  const known = withoutUnknownVariables(variables, unknown);
  return requireResult(known ? submit(known) : firstSubmission);
}

/** One extra calculation, as API v2 holds it now. */
export async function fetchV2HouseholdRunCalculation(
  countryId: string,
  calculationId: string,
  client: PublicApiClient = createPublicApiClient(),
  signal?: AbortSignal
): Promise<V2HouseholdRunCalculationItem> {
  const result = await requireResult(
    client.GET('/v2/household-run-calculations/{calculation_id}', {
      signal,
      params: {
        path: { calculation_id: calculationId },
        query: { country_id: publicApiCountryId(countryId) },
      },
    })
  );
  return result.item;
}

/**
 * Finds or starts the extra calculation of each side of a household
 * report's run, then reads each side not yet finished until it has
 * succeeded, returning both, or one has failed, rejecting with its reason;
 * then the other side is no longer read (it still runs on the service).
 * API v2's refusals reject with its status and message.
 */
export async function calculateV2HouseholdRunSides(
  request: V2HouseholdRunCalculationRequest,
  { client = createPublicApiClient(), ...pollOptions }: CalculateV2HouseholdOptions = {}
): Promise<V2HouseholdRunSides> {
  const stopWaiting = new AbortController();
  const stopWithCaller = () => stopWaiting.abort(pollOptions.signal?.reason);
  if (pollOptions.signal?.aborted) {
    stopWithCaller();
  }
  pollOptions.signal?.addEventListener('abort', stopWithCaller, { once: true });
  try {
    const started = await requestSides(request, client, stopWaiting.signal);
    const waitFor = async (
      side: 'baseline' | 'reform',
      calculation: V2HouseholdRunCalculationItem
    ) => {
      try {
        const finished = hasFinished(calculation)
          ? calculation
          : await pollUntilFinished({
              read: (signal) =>
                fetchV2HouseholdRunCalculation(request.countryId, calculation.id, client, signal),
              isFinished: hasFinished,
              timeoutMessage: 'The household calculation timed out.',
              ...pollOptions,
              signal: stopWaiting.signal,
            });
        if (finished.status !== 'succeeded' || !finished.result) {
          throw new V2HouseholdRunCalculationFailedError(side, finished.error_message);
        }
        return finished;
      } catch (error) {
        stopWaiting.abort();
        throw error;
      }
    };
    const [baseline, reform] = await Promise.all([
      waitFor('baseline', started.baseline),
      started.reform ? waitFor('reform', started.reform) : null,
    ]);
    return { baseline, reform };
  } finally {
    pollOptions.signal?.removeEventListener('abort', stopWithCaller);
  }
}
