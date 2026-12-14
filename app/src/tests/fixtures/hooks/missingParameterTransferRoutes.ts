import { US_DYNAMIC_PARAMETERS_RESULT } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  TEST_CURRENT_LAW_ID,
  TEST_TAX_BENEFIT_MODEL_ID,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { jsonResponse, type RouteHandler } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import {
  V2_REFORM_POLICY_ID,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import {
  ASSOCIATION_IDS,
  itemResponse,
  LEGACY_IDS,
  okResponse,
  policyItem,
  reportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  REMOVED_US_PARAMETER,
  v1PolicyContent,
} from '@/tests/fixtures/libs/flagship/missingParametersMocks';

/** The saved items' change to a parameter the model still has. */
export const KEPT_STANDARD_DEDUCTION = 20000;

/** The API v1 report's simulations: current law, then the reform. */
const CURRENT_LAW_SIMULATION_ID = 101;
const REFORM_SIMULATION_ID = 102;

/** What API v1 would answer a transfer that still wrote to it. */
const NEW_API_V1_POLICY_ID = 95800;
const NEW_API_V1_SIMULATION_ID = 201;
const NEW_API_V1_REPORT_ID = 700;

/** A saved reform that names only its API v1 policy. */
export const REFORM_ON_API_V1 = policyItem({
  id: ASSOCIATION_IDS.REFORM,
  name: 'Larger standard deduction',
  baseline: 'current-law',
  provenance: { source: 'manual', ref: null, confidence: null },
});

/** A saved report that names only its API v1 report. */
export const REPORT_ON_API_V1 = reportItem({
  name: 'Larger standard deduction',
  source_note: 'Hand-built',
});

/** A request that changes something, as the server received it. */
export interface ReceivedWrite {
  method: string;
  path: string;
  body: unknown;
}

/**
 * The API v1 and API v2 routes a missing-parameter transfer can reach, for
 * `stubPublicApiFetch`. The API v1 policy behind both saved items sets one
 * parameter the model has and one it no longer has. A saved item's PATCH
 * changes the item the server holds, and every write is kept in `writes`.
 */
export function missingParameterTransferRoutes(): {
  handlers: Record<string, RouteHandler>;
  writes: ReceivedWrite[];
} {
  const writes: ReceivedWrite[] = [];
  const recorded =
    (answer: (body: Record<string, unknown>) => Response): RouteHandler =>
    async (url, request) => {
      const body = (await request.json()) as Record<string, unknown>;
      writes.push({ method: request.method, path: publicApiPathOf(url), body });
      return answer(body);
    };
  const savedItem = (item: object): RouteHandler => {
    let held = item;
    const change = recorded((body) => {
      held = { ...held, ...body };
      return itemResponse(held);
    });
    return (url, request) => (request.method === 'GET' ? itemResponse(held) : change(url, request));
  };
  const simulation = (policyId: number) => () =>
    okResponse({ population_type: 'geography', population_id: 'us', policy_id: policyId });

  return {
    writes,
    handlers: {
      // The catalog app v3 loads on demand.
      '/v2/model-catalog/parameters': (url) =>
        okResponse(catalogParametersResult(url.searchParams.getAll('name'))),
      '/v2/model-catalog/dynamic-parameters': () => okResponse(US_DYNAMIC_PARAMETERS_RESULT),
      // The saved items, and the API v1 records they name.
      [`/v2/user-policies/${ASSOCIATION_IDS.REFORM}`]: savedItem(REFORM_ON_API_V1),
      [`/v2/user-reports/${ASSOCIATION_IDS.REPORT}`]: savedItem(REPORT_ON_API_V1),
      [`/us/policy/${LEGACY_IDS.POLICY}`]: () =>
        okResponse(
          v1PolicyContent(
            {
              [STANDARD_DEDUCTION_SINGLE]: { '2026-01-01.2100-12-31': KEPT_STANDARD_DEDUCTION },
              [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 },
            },
            [REMOVED_US_PARAMETER]
          )
        ),
      [`/us/policy/${TEST_CURRENT_LAW_ID}`]: () => okResponse(v1PolicyContent({}, [])),
      [`/us/report/${LEGACY_IDS.REPORT}`]: () =>
        okResponse({
          id: LEGACY_IDS.REPORT,
          country_id: 'us',
          simulation_1_id: String(CURRENT_LAW_SIMULATION_ID),
          simulation_2_id: String(REFORM_SIMULATION_ID),
          year: '2026',
        }),
      [`/us/simulation/${CURRENT_LAW_SIMULATION_ID}`]: simulation(TEST_CURRENT_LAW_ID),
      [`/us/simulation/${REFORM_SIMULATION_ID}`]: simulation(LEGACY_IDS.POLICY),
      // What a transfer creates on API v2.
      '/v2/policies': recorded((body) =>
        itemResponse(
          {
            id: V2_REFORM_POLICY_ID,
            country_id: 'us',
            tax_benefit_model_id: TEST_TAX_BENEFIT_MODEL_ID,
            created_at: '2026-12-14T10:00:00Z',
            updated_at: '2026-12-14T10:00:00Z',
            parameter_values: (body.parameter_values as Record<string, unknown>[]).map(
              (parameterValue) => ({
                ...parameterValue,
                id: 'b0000000-0000-4000-8000-000000000001',
                parameter_name: STANDARD_DEDUCTION_SINGLE,
              })
            ),
          },
          201
        )
      ),
      '/v2/reports': recorded(() =>
        itemResponse(v2RunningEconomyReport({ region_code: 'us' }), 201)
      ),
      // What a transfer that still wrote to API v1 would create.
      '/us/policy': recorded(() => okResponse({ policy_id: NEW_API_V1_POLICY_ID }, 201)),
      '/us/simulation': recorded((body) =>
        okResponse({ ...body, id: NEW_API_V1_SIMULATION_ID, country_id: 'us' }, 201)
      ),
      '/us/report': recorded((body) =>
        okResponse({ ...body, id: NEW_API_V1_REPORT_ID, country_id: 'us', status: 'pending' }, 201)
      ),
      [`/us/economy/${NEW_API_V1_POLICY_ID}/over/${TEST_CURRENT_LAW_ID}`]: () =>
        jsonResponse({ status: 'computing', message: null, result: null }),
    },
  };
}
