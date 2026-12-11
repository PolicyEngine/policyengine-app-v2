import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { V2HouseholdRunCalculationItem } from '@/api/v2HouseholdRunCalculations';
import {
  calculationOutput,
  US_SINGLE_PARENT_REFORM_SITUATION,
  V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
  V2_CALCULATION_POLICYENGINE_VERSION,
  V2_REFORM_POLICY_ID,
  type RouteAnswer,
} from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import { itemResponse } from '@/tests/fixtures/api/v2UserMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';

/** A household report, its run, and the simulations and simulation runs of its two sides. */
export const V2_HOUSEHOLD_REPORT_IDS = {
  REPORT: '6d6d6d6d-6d6d-4d6d-8d6d-6d6d6d6d6d6d',
  RUN: '7e7e7e7e-7e7e-4e7e-8e7e-7e7e7e7e7e7e',
  BASELINE_SIMULATION: '8f8f8f8f-8f8f-4f8f-8f8f-8f8f8f8f8f8f',
  REFORM_SIMULATION: '9a9a9a9a-9a9a-4a9a-8a9a-9a9a9a9a9a9a',
  BASELINE_SIMULATION_RUN: 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
  REFORM_SIMULATION_RUN: 'b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2',
} as const;

const CREATED_AT = '2026-12-03T10:00:00Z';

export const SUBMIT_REPORT = 'POST /v2/reports';
export const READ_HOUSEHOLD_REPORT = `GET /v2/reports/${V2_HOUSEHOLD_REPORT_IDS.REPORT}`;

/**
 * The single parent's household report, current law against the reform, at
 * its run in `status`. Once the run has succeeded, `result` holds each
 * side's calculated household, as `/v2/household-calculations` answers
 * one; once it has failed, `failure` holds the reform side's error.
 */
export function householdReportItem(
  status: V2HouseholdReportItem['status'] = 'succeeded',
  { reform = true }: { reform?: boolean } = {}
): V2HouseholdReportItem {
  const succeeded = status === 'succeeded';
  const failed = status === 'failed';
  return {
    id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
    country_id: 'us',
    label: null,
    description: null,
    dataset_independent_key: null,
    year: Number(V2_CODEC_YEAR),
    baseline_simulation: {
      id: V2_HOUSEHOLD_REPORT_IDS.BASELINE_SIMULATION,
      policy_id: null,
      dynamic_id: null,
    },
    reform_simulation: reform
      ? {
          id: V2_HOUSEHOLD_REPORT_IDS.REFORM_SIMULATION,
          policy_id: V2_REFORM_POLICY_ID,
          dynamic_id: null,
        }
      : null,
    options: {},
    created_at: CREATED_AT,
    current_versions: {
      country_package_version: V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
      policyengine_version: V2_CALCULATION_POLICYENGINE_VERSION,
    },
    kind: 'household',
    household_id: STORED_V2_HOUSEHOLD_ID,
    status,
    run:
      status === 'not_run'
        ? null
        : {
            id: V2_HOUSEHOLD_REPORT_IDS.RUN,
            status,
            country_package_version: V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
            policyengine_version: V2_CALCULATION_POLICYENGINE_VERSION,
            baseline_simulation_run_id: V2_HOUSEHOLD_REPORT_IDS.BASELINE_SIMULATION_RUN,
            reform_simulation_run_id: reform ? V2_HOUSEHOLD_REPORT_IDS.REFORM_SIMULATION_RUN : null,
            error_message: failed ? 'The household function failed.' : null,
            created_at: CREATED_AT,
            started_at: status === 'pending' ? null : CREATED_AT,
            completed_at: succeeded || failed ? CREATED_AT : null,
          },
    result: succeeded
      ? {
          baseline: calculationOutput(),
          reform: reform
            ? calculationOutput({
                household: US_SINGLE_PARENT_REFORM_SITUATION as never,
              })
            : null,
        }
      : null,
    failure: failed
      ? {
          baseline: null,
          reform: reform
            ? {
                code: 'invalid_inputs',
                message: 'The model has no input named eitc_bonus.',
                input_errors: [],
                spm_error: null,
              }
            : null,
        }
      : null,
    // Each side's run calculated every variable; a report with no run has none.
    calculated_variables: status === 'not_run' ? null : { baseline: null, reform: null },
  };
}

/** A household report as `POST /v2/reports` and `GET /v2/reports/{report_id}` answer it. */
export function householdReportResponse(item: unknown, status = 200): Response {
  return itemResponse(item, status);
}

/**
 * `POST /v2/reports` and `GET /v2/reports/{report_id}` for the single
 * parent's household report: created pending, then read running, then
 * succeeded.
 */
export function householdReportRoutes({ reform = true }: { reform?: boolean } = {}): Record<
  string,
  RouteAnswer | RouteAnswer[]
> {
  return {
    [SUBMIT_REPORT]: () => householdReportResponse(householdReportItem('pending', { reform }), 201),
    [READ_HOUSEHOLD_REPORT]: [
      () => householdReportResponse(householdReportItem('running', { reform })),
      () => householdReportResponse(householdReportItem('succeeded', { reform })),
    ],
  };
}

/** The run of the household report a re-run starts (`POST /v2/reports/{id}/runs`). */
export const V2_HOUSEHOLD_RERUN_ID = 'd4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4';
/** When the re-run's run was created, started and finished: midday UTC, the same date anywhere. */
const RERUN_AT = '2026-12-10T12:00:00Z';
/** Versions older than the ones API v2 runs now (`current_versions`). */
export const V2_OLDER_HOUSEHOLD_VERSIONS = {
  country_package_version: '1.650.0',
  policyengine_version: '9.2.0',
} as const;

/**
 * The single parent's household report at its run, calculated on versions
 * older than the ones API v2 runs now: out of date.
 */
export function outOfDateHouseholdReportItem(
  status: V2HouseholdReportItem['status'] = 'succeeded'
): V2HouseholdReportItem {
  const item = householdReportItem(status);
  return { ...item, run: item.run && { ...item.run, ...V2_OLDER_HOUSEHOLD_VERSIONS } };
}

/**
 * The single parent's household report at the run a re-run started, on
 * the versions API v2 runs now, in `status`.
 */
export function rerunHouseholdReportItem(
  status: V2HouseholdReportItem['status'] = 'pending'
): V2HouseholdReportItem {
  const item = householdReportItem(status);
  const finished = status === 'succeeded' || status === 'failed';
  return {
    ...item,
    run: item.run && {
      ...item.run,
      id: V2_HOUSEHOLD_RERUN_ID,
      created_at: RERUN_AT,
      started_at: status === 'pending' ? null : RERUN_AT,
      completed_at: finished ? RERUN_AT : null,
    },
  };
}

/** The two sides' stored extra calculations of the household report's run. */
export const V2_RUN_CALCULATION_IDS = {
  BASELINE: 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1',
  REFORM: 'c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2',
} as const;

export const REQUEST_RUN_CALCULATIONS = `POST /v2/reports/${V2_HOUSEHOLD_REPORT_IDS.REPORT}/runs/${V2_HOUSEHOLD_REPORT_IDS.RUN}/household-calculations`;
export const readRunCalculation = (calculationId: string) =>
  `GET /v2/household-run-calculations/${calculationId}`;

/**
 * One side's stored extra calculation, in `status`: once succeeded, with
 * the calculated household (the single parent's under the side's policy);
 * once failed, with the reason.
 */
export function runCalculationItem(
  side: 'baseline' | 'reform',
  status: V2HouseholdRunCalculationItem['status'] = 'succeeded',
  { variables = ['household_net_income'], axes = null }: Partial<V2HouseholdRunCalculationItem> = {}
): V2HouseholdRunCalculationItem {
  return {
    id: side === 'baseline' ? V2_RUN_CALCULATION_IDS.BASELINE : V2_RUN_CALCULATION_IDS.REFORM,
    status,
    variables,
    axes,
    result:
      status === 'succeeded'
        ? side === 'baseline'
          ? calculationOutput()
          : calculationOutput({ household: US_SINGLE_PARENT_REFORM_SITUATION as never })
        : null,
    error_message: status === 'failed' ? `The ${side} calculation failed.` : null,
    created_at: CREATED_AT,
    completed_at: status === 'succeeded' || status === 'failed' ? CREATED_AT : null,
  };
}

/** Each side's extra calculation, as the request route answers it (201, found or created). */
export function runCalculationPairResponse(
  baseline: V2HouseholdRunCalculationItem,
  reform: V2HouseholdRunCalculationItem | null
): Response {
  return new Response(
    JSON.stringify({ status: 'ok', message: null, result: { baseline, reform } }),
    { status: 201, headers: { 'Content-Type': 'application/json' } }
  );
}

/**
 * API v2's refusal of listed variables the model it runs lacks (422
 * `unknown_variables`), as a household report's creation and its run's
 * extra calculations answer it.
 */
export function unknownVariablesResponse(names: string[]): Response {
  return new Response(
    JSON.stringify({
      status: 'error',
      message: `Unknown variables: ${names.join(', ')}`,
      code: 'unknown_variables',
      unknown_variables: names,
    }),
    { status: 422, headers: { 'Content-Type': 'application/json' } }
  );
}

/**
 * API v2's reason for refusing to link a household's copy into a report's
 * year (422), as `copy_household_into_year` words it.
 */
export const HOUSEHOLD_COPY_REFUSED_MESSAGE =
  "The household has inputs for more than one year (2026, 2027): changing the year can't choose which values to copy";
