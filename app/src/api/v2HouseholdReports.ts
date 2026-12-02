import {
  createPublicApiClient,
  publicApiCountryId,
  requireResult,
  type PublicApiClient,
} from '@/api/publicApi/client';
import type { components } from '@/api/publicApi/schema';
import type { CalculateV2HouseholdOptions } from '@/api/v2HouseholdCalculations';
import { pollUntilFinished } from '@/api/v2Polling';
import { UnexpectedReportKindError, type V2ReportItem } from '@/api/v2Reports';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import { householdRunFromV2Sides, type V2CalculatedSide } from '@/libs/flagship/v2HouseholdRun';
import type { V2HouseholdItem } from '@/types/v2Households';

/**
 * Household reports on API v2 (`/v2/reports`, kind household): one stored
 * household calculated under a baseline and, optionally, a reform, in the
 * household's default year. The simulation service finds or creates the
 * report, a household simulation for each side and the report's run on
 * the versions API v2 runs now, so an identical request joins that run
 * unless it failed. One household function call calculates both sides,
 * and a read of the report at its run gives each side's calculated
 * household once the run has succeeded, or each side's error once it has
 * failed. A report keeps every run; a user keeps one through
 * `/v2/user-reports`, whose row names the run its page shows.
 */

type Schemas = components['schemas'];

export type V2HouseholdReportItem = Schemas['HouseholdReportItem'];

export interface V2HouseholdReportRequest {
  countryId: string;
  /** The stored household (`/v2/households`). */
  householdId: string;
  /** A v2 policy (`/v2/policies`); null for current law. */
  baselinePolicyId: string | null;
  /** The reform's v2 policy; the baseline's for a report of the baseline alone. */
  reformPolicyId: string | null;
}

/**
 * A report a link names that is not a household report, such as an
 * economy report. Reading it again cannot change that.
 */
export class V2NotHouseholdReportError extends Error {
  constructor() {
    super('This report is not a household report.');
    this.name = 'V2NotHouseholdReportError';
  }
}

/**
 * A household report whose run failed. Reading the same run again cannot
 * change that: only a new run (`POST /v2/reports/{id}/runs`) calculates it
 * again.
 */
export class V2HouseholdReportFailedError extends Error {
  /** Why it failed: a side's error, else the run's, when API v2 gave one. */
  readonly reason: string | null;

  constructor(reason: string | null) {
    super(reason || "This household report's calculation failed.");
    this.name = 'V2HouseholdReportFailedError';
    this.reason = reason;
  }
}

/** A household report with no run: nothing has calculated it, and reading it starts nothing. */
export class V2HouseholdReportNotRunError extends Error {
  constructor() {
    super('This household report has not been calculated.');
    this.name = 'V2HouseholdReportNotRunError';
  }
}

function asHouseholdReport(item: V2ReportItem): V2HouseholdReportItem {
  if (item.kind !== 'household') {
    throw new V2NotHouseholdReportError();
  }
  return item;
}

/**
 * Creates a household report for a stored household and starts its run,
 * or joins the run an identical request started. Answers the report with
 * that run. API v2 refuses, before anything is created, a household or
 * policy the country lacks (404), and a country without household
 * calculations or a household without a default year (422); 503 when the
 * simulation service is unavailable.
 */
export async function submitV2HouseholdReport(
  { countryId, householdId, baselinePolicyId, reformPolicyId }: V2HouseholdReportRequest,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2HouseholdReportItem> {
  const country = publicApiCountryId(countryId);
  const result = await requireResult(
    client.POST('/v2/reports', {
      params: { query: { country_id: country } },
      body: {
        kind: 'household',
        country_id: country,
        household_id: householdId,
        baseline: { policy_id: baselinePolicyId },
        reform: reformPolicyId === baselinePolicyId ? null : { policy_id: reformPolicyId },
      },
    })
  );
  if (result.item.kind !== 'household') {
    throw new UnexpectedReportKindError('household');
  }
  return result.item;
}

/**
 * A household report at the run `runId` names (404 when it is not one of
 * the report's runs), with each side's calculated household once that run
 * has succeeded. Without a run, API v2 chooses one. A report of another
 * kind is refused (V2NotHouseholdReportError).
 */
export async function fetchV2HouseholdReport(
  countryId: string,
  reportId: string,
  {
    runId,
    client = createPublicApiClient(),
    signal,
  }: { runId?: string | null; client?: PublicApiClient; signal?: AbortSignal } = {}
): Promise<V2HouseholdReportItem> {
  const result = await requireResult(
    client.GET('/v2/reports/{report_id}', {
      signal,
      params: {
        path: { report_id: reportId },
        query: {
          country_id: publicApiCountryId(countryId),
          ...(runId ? { run_id: runId } : {}),
        },
      },
    })
  );
  return asHouseholdReport(result.item);
}

/** A failed run's reason: the first side's error, else the run's own. */
function failureOf(item: V2HouseholdReportItem): V2HouseholdReportFailedError {
  const side = item.failure?.baseline ?? item.failure?.reform;
  return new V2HouseholdReportFailedError(side?.message || item.run?.error_message || null);
}

/**
 * Reads a household report at the run `runId` names until that run has
 * succeeded, returning the report, or failed, rejecting with
 * V2HouseholdReportFailedError. A report with no run rejects with
 * V2HouseholdReportNotRunError, and a run that does not finish within the
 * time limit with a timeout.
 */
export async function waitForV2HouseholdReport(
  countryId: string,
  reportId: string,
  runId: string | null,
  { client = createPublicApiClient(), ...pollOptions }: CalculateV2HouseholdOptions = {}
): Promise<V2HouseholdReportItem> {
  const item = await pollUntilFinished({
    read: (signal) => fetchV2HouseholdReport(countryId, reportId, { runId, client, signal }),
    isFinished: ({ status }) => status !== 'pending' && status !== 'running',
    timeoutMessage: 'The household report timed out.',
    ...pollOptions,
  });
  if (item.status === 'not_run' || !item.run) {
    throw new V2HouseholdReportNotRunError();
  }
  if (item.status === 'failed') {
    throw failureOf(item);
  }
  return item;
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
  const side = (output: Schemas['HouseholdCalculationOutputItem']): V2CalculatedSide => ({
    output,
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
