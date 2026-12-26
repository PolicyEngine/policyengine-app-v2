import {
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import { jsonResponse, type RouteHandler } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import {
  answerParameters,
  PARAMETERS_PATH,
  v1PolicyPath,
} from '@/tests/fixtures/hooks/useFlagshipHouseholdPoliciesMocks';
import {
  BASELINE_POLICY_ID,
  BASELINE_RESULT,
  CREATED_HOUSEHOLD_ID,
  REFORM_POLICY_ID,
  REFORM_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';

/** What the report's API v1 reform sets: a larger single filer's standard deduction. */
export const API_V1_REFORM_POLICY_JSON = {
  [STANDARD_DEDUCTION_SINGLE]: { '2026-01-01.2100-12-31': 20000 },
};

export const CALCULATE_FULL_PATH = '/us/calculate-full';
const HOUSEHOLDS_PATH = '/us/household';

/** Where API v1 answers the stored household calculated under a policy. */
export const householdUnderPolicyPath = (policyId: string) =>
  `${HOUSEHOLDS_PATH}/${CREATED_HOUSEHOLD_ID}/policy/${policyId}`;

const okResponse = (result: unknown) => jsonResponse({ status: 'ok', message: null, result });

const v1Policy = (policyId: string, policyJson: Record<string, unknown>) => () =>
  okResponse({
    id: Number(policyId),
    country_id: 'us',
    label: null,
    api_version: '1.0.0',
    policy_json: policyJson,
    policy_hash: 'hash',
  });

/**
 * API v1 storing one household and calculating it under current law and the
 * reform, beside the API v2 catalog app v3 loads its names from. Any
 * `/v2/reports` or `/v2/households` request has no answer here.
 */
export function apiV1ReportHouseholdRoutes(): Record<string, RouteHandler> {
  let storedHousehold: unknown;
  return {
    [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
    [PARAMETERS_PATH]: answerParameters,
    [v1PolicyPath(BASELINE_POLICY_ID)]: v1Policy(BASELINE_POLICY_ID, {}),
    [v1PolicyPath(REFORM_POLICY_ID)]: v1Policy(REFORM_POLICY_ID, API_V1_REFORM_POLICY_JSON),
    [HOUSEHOLDS_PATH]: async (_url, request) => {
      storedHousehold = (await request.clone().json()).data;
      return okResponse({ household_id: CREATED_HOUSEHOLD_ID });
    },
    [`${HOUSEHOLDS_PATH}/${CREATED_HOUSEHOLD_ID}`]: () =>
      okResponse({
        id: CREATED_HOUSEHOLD_ID,
        country_id: 'us',
        label: null,
        api_version: '1.0.0',
        household_json: storedHousehold,
        household_hash: 'hash',
      }),
    [householdUnderPolicyPath(BASELINE_POLICY_ID)]: () => okResponse(BASELINE_RESULT),
    [householdUnderPolicyPath(REFORM_POLICY_ID)]: () => okResponse(REFORM_RESULT),
    // The charts' calculation stays running: these tests read what was asked.
    [CALCULATE_FULL_PATH]: () => new Promise<Response>(() => {}),
  };
}
