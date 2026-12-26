import type { V2PolicyItem } from '@/api/reformStore';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import { TEST_CURRENT_LAW_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { jsonResponse, type RouteHandler } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  STANDARD_DEDUCTION_JOINT,
  STANDARD_DEDUCTION_SINGLE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_REFORM_POLICY_ID } from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import type { Policy } from '@/types/ingredients/Policy';

/**
 * The policies app v3's standalone household report holds on the API v2
 * routes: current law as the model catalog's current-law ID (API v1's
 * current-law number), and each reform as the ID of its `/v2/policies` record.
 */
export const CURRENT_LAW_POLICY_ID = String(TEST_CURRENT_LAW_ID);

/** The household report's reform: its `/v2/policies` record's ID. */
export const HOUSEHOLD_REFORM_POLICY_ID = V2_REFORM_POLICY_ID;

/** A saved reform the household report is compared with, in place of current law. */
export const SAVED_BASELINE_POLICY_ID = '6d6d6d6d-6d6d-4d6d-8d6d-6d6d6d6d6d6d';

/** The path API v2 answers a policy on. */
export const v2PolicyPath = (policyId: string) => `/v2/policies/${policyId}`;

/** The path API v1 answers a policy on, which the API v2 routes never ask. */
export const v1PolicyPath = (policyId: string) => `/us/policy/${policyId}`;

export const PARAMETERS_PATH = '/v2/model-catalog/parameters';

/** A `/v2/policies` record that sets one parameter from 2026 onward. */
function v2PolicyItem(id: string, parameterName: string, value: number): V2PolicyItem {
  return {
    id,
    country_id: 'us',
    tax_benefit_model_id: 'd0000000-0000-4000-8000-000000000001',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    parameter_values: [
      {
        id: `${id.slice(0, 8)}-0000-4000-8000-000000000001`,
        parameter_id: `${id.slice(0, 8)}-0000-4000-8000-000000000002`,
        parameter_name: parameterName,
        value,
        start_date: '2026-01-01T00:00:00Z',
        end_date: null,
      },
    ],
    missing_parameters: [],
  } as V2PolicyItem;
}

/** The reform as API v2 answers it: a larger single filer's standard deduction. */
export const HOUSEHOLD_REFORM_POLICY_ITEM = v2PolicyItem(
  HOUSEHOLD_REFORM_POLICY_ID,
  STANDARD_DEDUCTION_SINGLE,
  20000
);

/** The saved baseline reform as API v2 answers it: a larger joint standard deduction. */
export const SAVED_BASELINE_POLICY_ITEM = v2PolicyItem(
  SAVED_BASELINE_POLICY_ID,
  STANDARD_DEDUCTION_JOINT,
  40000
);

/** Current law, as the page shows it: a policy that sets nothing. */
export const CURRENT_LAW_POLICY: Policy = {
  id: CURRENT_LAW_POLICY_ID,
  countryId: 'us',
  parameters: [],
};

/** Current law named as API v2's report pages name it. */
export const V2_CURRENT_LAW_POLICY: Policy = {
  id: V2_CURRENT_LAW_POLICY_ID,
  countryId: 'us',
  parameters: [],
};

/** The reform in the app's model: its dated value, with an open end as v1's forever. */
export const HOUSEHOLD_REFORM_POLICY: Policy = {
  id: HOUSEHOLD_REFORM_POLICY_ID,
  countryId: 'us',
  parameters: [
    {
      name: STANDARD_DEDUCTION_SINGLE,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 20000 }],
    },
  ],
};

/** The saved baseline reform in the app's model. */
export const SAVED_BASELINE_POLICY: Policy = {
  id: SAVED_BASELINE_POLICY_ID,
  countryId: 'us',
  parameters: [
    {
      name: STANDARD_DEDUCTION_JOINT,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 40000 }],
    },
  ],
};

/** The catalog's answer for the parameters a request names. */
export function answerParameters(url: URL): Response {
  return jsonResponse({
    status: 'ok',
    message: null,
    result: catalogParametersResult(url.searchParams.getAll('name')),
  });
}

/** API v2 answering each policy by its `/v2/policies` path, and the catalog's parameters. */
export function householdPolicyRoutes(
  items: V2PolicyItem[] = [HOUSEHOLD_REFORM_POLICY_ITEM, SAVED_BASELINE_POLICY_ITEM]
): Record<string, RouteHandler> {
  return {
    ...Object.fromEntries(
      items.map((item) => [v2PolicyPath(item.id), () => jsonResponse(v2ItemEnvelope(item))])
    ),
    [PARAMETERS_PATH]: answerParameters,
  };
}

/** A handler that fails with 503 the first time, then answers as `later` does. */
export function failingOnce(later: RouteHandler): RouteHandler {
  let attempts = 0;
  return (url, request) => {
    attempts += 1;
    return attempts === 1
      ? jsonResponse({ status: 'error', message: 'Unavailable' }, 503)
      : later(url, request);
  };
}
