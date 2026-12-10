import {
  reportPath,
  type FlagshipReportRecord,
  type FlagshipReportStore,
} from '@/api/flagshipReportStore';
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
import {
  calculateV2HouseholdRunSides,
  V2HouseholdRunVariablesUnknownError,
} from '@/api/v2HouseholdRunCalculations';
import { pollUntilFinished } from '@/api/v2Polling';
import { UnexpectedReportKindError, type V2ReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import type { CountryId } from '@/libs/countries';
import { clampStoreText } from '@/libs/flagship/storeText';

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

/** One side's calculated household in a succeeded report, as `/v2/household-calculations` answers one. */
export type V2HouseholdReportSideOutput = Schemas['HouseholdCalculationOutputItem'];

export type V2HouseholdReportItem = Schemas['HouseholdReportItem'];

export interface V2HouseholdReportRequest {
  countryId: string;
  /** The stored household (`/v2/households`). */
  householdId: string;
  /** A v2 policy (`/v2/policies`); null for current law. */
  baselinePolicyId: string | null;
  /** The reform's v2 policy; the baseline's for a report of the baseline alone. */
  reformPolicyId: string | null;
  /**
   * The dynamic (`/v2/dynamics`) both sides run with: an economy report's,
   * for the households on its Household tab; none for the model's defaults.
   */
  dynamicId?: string | null;
  /**
   * The variables each side calculates for the household as entered; every
   * variable when absent or empty (an empty list is not sent: API v2
   * refuses one). A request that joins an
   * existing run gets the variables that run holds. Those the model API v2
   * runs lacks are dropped (see submitV2HouseholdReport).
   */
  variables?: readonly string[];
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
  /**
   * The report as read at the failed run, when it was read: a page shows
   * the run's versions and offers a re-run from it.
   */
  readonly report: V2HouseholdReportItem | undefined;

  constructor(reason: string | null, report?: V2HouseholdReportItem) {
    super(reason || "This household report's calculation failed.");
    this.name = 'V2HouseholdReportFailedError';
    this.reason = reason;
    this.report = report;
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
 * Runs a household report again (`POST /v2/reports/{report_id}/runs`):
 * both sides are calculated again as a new run, the report's earlier runs
 * kept. Answers the report with that run. Sent with a user's credential,
 * API v2 records the run as that user's. The variables listed are the ones
 * the new run calculates; a page whose model catalog is older than the
 * model API v2 runs may list some that model no longer has, which are
 * dropped and the re-run sent again, as submitV2HouseholdReport does. An
 * empty list is not sent, since API v2 refuses one.
 */
export async function rerunV2HouseholdReport(
  countryId: string,
  reportId: string,
  variables: readonly string[],
  client: PublicApiClient = createPublicApiClient()
): Promise<V2HouseholdReportItem> {
  const rerun = (listed: readonly string[]) =>
    client.POST('/v2/reports/{report_id}/runs', {
      params: {
        path: { report_id: reportId },
        query: { country_id: publicApiCountryId(countryId) },
      },
      // API v2's own defaults, written out: a household report's sides are
      // always calculated again, and it has no cliffs.
      body: {
        force: false,
        include_cliffs: false,
        ...(listed.length ? { variables: [...listed] } : {}),
      },
    });
  const firstRerun = rerun(variables);
  const known = variables.length
    ? withoutUnknownVariables(variables, await unknownVariablesOf(firstRerun))
    : null;
  const result = await requireResult(known ? rerun(known) : firstRerun);
  return asHouseholdReport(result.item);
}

/**
 * Creates a household report for a stored household and starts its run,
 * or joins the run an identical request started. Answers the report with
 * that run. API v2 refuses, before anything is created, a household or
 * policy the country lacks (404), and a country without household
 * calculations or a household without a default year (422); 503 when the
 * simulation service is unavailable. A page whose model catalog is older
 * than the model API v2 runs may list variables that model no longer has:
 * API v2 refuses them (422 `unknown_variables`), so they are dropped and
 * the report is submitted again, and the page reads them as missing, as
 * household calculations do (submitV2HouseholdCalculation). A list of none
 * but those keeps the refusal, since a report without variables would
 * calculate every one.
 */
export async function submitV2HouseholdReport(
  {
    countryId,
    householdId,
    baselinePolicyId,
    reformPolicyId,
    dynamicId,
    variables,
  }: V2HouseholdReportRequest,
  client: PublicApiClient = createPublicApiClient()
): Promise<V2HouseholdReportItem> {
  const country = publicApiCountryId(countryId);
  // Both sides run with the dynamic, as an economy report's simulations do.
  const side = (policyId: string | null) => ({
    policy_id: policyId,
    ...(dynamicId ? { dynamic_id: dynamicId } : {}),
  });
  const submit = (listed: readonly string[] | undefined) =>
    client.POST('/v2/reports', {
      params: { query: { country_id: country } },
      body: {
        kind: 'household',
        country_id: country,
        household_id: householdId,
        baseline: side(baselinePolicyId),
        reform: reformPolicyId === baselinePolicyId ? null : side(reformPolicyId),
        ...(listed?.length ? { variables: [...listed] } : {}),
      },
    });
  const firstSubmission = submit(variables);
  const known = variables?.length
    ? withoutUnknownVariables(variables, await unknownVariablesOf(firstSubmission))
    : null;
  const result = await requireResult(known ? submit(known) : firstSubmission);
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

/**
 * A household report read at a failed run, as an error: its reason is the
 * first side's error, else the run's own.
 */
export function householdRunFailure(item: V2HouseholdReportItem): V2HouseholdReportFailedError {
  const side = item.failure?.baseline ?? item.failure?.reform;
  return new V2HouseholdReportFailedError(side?.message || item.run?.error_message || null, item);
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
    throw householdRunFailure(item);
  }
  return item;
}

/** A household report saved by the session: its record, and the page path that opens it. */
export interface SavedV2HouseholdReport {
  record: FlagshipReportRecord;
  path: string;
}

/**
 * Saves a household report the session has calculated, at the run it
 * calculated, as economy reports are saved: with an account, a
 * `/v2/user-reports` row naming the report with that run as current, whose
 * ID is the link anyone can open; without one, a record in this browser,
 * linked by the report's ID with the run (`?run=`), since nothing else
 * stores that run. Nothing is calculated again. A name left empty saves
 * none. The saved reforms it ran and was compared with, when known, are
 * recorded as an economy report's are, so the report list shows it under
 * its reform. It holds no parameter values: its page reads the report's
 * own policies.
 */
export async function saveV2HouseholdReport(
  store: FlagshipReportStore,
  {
    countryId,
    year,
    report,
    name,
    reformId = null,
    baselineReformId = null,
  }: {
    countryId: CountryId;
    year: string;
    report: { reportId: string; runId: string };
    name: string;
    /** The saved reform (`/v2/user-policies` row) the report ran, under which the report list shows it. */
    reformId?: string | null;
    /** The saved reform the report was compared with; null for current law. */
    baselineReformId?: string | null;
  }
): Promise<SavedV2HouseholdReport> {
  const record = await store.create({
    countryId,
    apiReportId: null,
    reportId: report.reportId,
    reportRunId: report.runId,
    title: clampStoreText(name.trim()) || null,
    sourceNote: null,
    year,
    reformId,
    budgetWindowYears: null,
    baselineReformId,
  });
  return { record, path: reportPath(countryId, record) };
}

/**
 * The variables the page reads that some side of the report's run did not
 * calculate (`calculated_variables`, a side's null meaning every variable):
 * a run joined from another request, or a saved report's older run, may
 * have calculated fewer.
 */
export function uncalculatedVariables(
  report: V2HouseholdReportItem,
  variables: readonly string[]
): string[] {
  const calculated = report.calculated_variables;
  if (!calculated) {
    return [];
  }
  const sides = report.reform_simulation
    ? [calculated.baseline, calculated.reform]
    : [calculated.baseline];
  const missing = new Set<string>();
  for (const side of sides) {
    if (side) {
      variables.filter((name) => !side.includes(name)).forEach((name) => missing.add(name));
    }
  }
  return [...missing];
}

/** A calculated household with another calculation's values added where it has none. */
function withValuesFrom(
  household: V2HouseholdReportSideOutput['household'],
  extra: V2HouseholdReportSideOutput['household']
): V2HouseholdReportSideOutput['household'] {
  type Groups = Record<string, Record<string, Record<string, unknown>>>;
  const merged = structuredClone(household) as unknown as Groups;
  for (const [group, entities] of Object.entries(extra as unknown as Groups)) {
    for (const [entityId, values] of Object.entries(entities ?? {})) {
      const target = merged[group]?.[entityId];
      if (!target) {
        continue;
      }
      for (const [variable, value] of Object.entries(values)) {
        if (!(variable in target)) {
          target[variable] = value;
        }
      }
    }
  }
  return merged as unknown as V2HouseholdReportSideOutput['household'];
}

/**
 * A run on older versions than the current ones that lacks variables the
 * page reads: API v2 calculates nothing more for such a run (409), so only
 * re-running the report gives them. It carries the report as read and the
 * variables it lacks, so a page can show what the run holds.
 */
export class V2HouseholdReportOutOfDateError extends Error {
  readonly report: V2HouseholdReportItem;
  readonly lacking: string[];

  constructor(report: V2HouseholdReportItem, lacking: string[]) {
    super('This report was calculated on an older version of the model.');
    this.name = 'V2HouseholdReportOutOfDateError';
    this.report = report;
    this.lacking = lacking;
  }
}

/**
 * A succeeded household report with every variable the page reads: any
 * that a side of its run did not calculate are calculated for that run as
 * one stored extra calculation with no axes (calculateV2HouseholdRunSides)
 * and filled into each side's household. A run that calculated them all is
 * answered as it is, with nothing sent. A run on older versions than the
 * current ones gets no extra calculation: that rejects with
 * V2HouseholdReportOutOfDateError, carrying the report as read. Variables
 * the model API v2 runs lacks are not calculated, and a run lacking only
 * those is answered as read.
 */
export async function completeV2HouseholdReport(
  report: V2HouseholdReportItem,
  variables: readonly string[],
  options: CalculateV2HouseholdOptions = {}
): Promise<V2HouseholdReportItem> {
  const missing = uncalculatedVariables(report, variables);
  if (missing.length === 0 || !report.run || !report.result) {
    return report;
  }
  let sides: Awaited<ReturnType<typeof calculateV2HouseholdRunSides>>;
  try {
    sides = await calculateV2HouseholdRunSides(
      {
        countryId: report.country_id,
        reportId: report.id,
        runId: report.run.id,
        variables: missing,
        axes: null,
      },
      options
    );
  } catch (error) {
    if (isV2ApiError(error, 409)) {
      throw new V2HouseholdReportOutOfDateError(report, missing);
    }
    // The model lacks every variable the run lacks: the page reads them as missing.
    if (error instanceof V2HouseholdRunVariablesUnknownError) {
      return report;
    }
    throw error;
  }
  const { baseline, reform } = report.result;
  return {
    ...report,
    result: {
      baseline: {
        ...baseline,
        household: withValuesFrom(baseline.household, sides.baseline.result!.household),
      },
      reform:
        reform && sides.reform?.result
          ? {
              ...reform,
              household: withValuesFrom(reform.household, sides.reform.result.household),
            }
          : reform,
    },
  };
}
