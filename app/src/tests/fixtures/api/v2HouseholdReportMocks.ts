import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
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
