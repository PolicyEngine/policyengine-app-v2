import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { CURRENT_YEAR } from '@/constants';
import { useBillEconomy, useV2BillEconomy } from '@/hooks/useBillEconomy';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import {
  catalogParametersResult,
  STANDARD_DEDUCTION_SINGLE_ID,
} from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import { TEST_TAX_BENEFIT_MODEL_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import {
  V2_REFORM_POLICY_ID,
  v2EconomyReport,
  v2ErrorBody,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { seedV2ModelCatalog, v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2', so parameters load on demand from the catalog. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const CALIFORNIA_BILL = {
  id: 'ca-ab1',
  title: 'California AB1',
  state: 'CA',
  provisions: [{ path: STANDARD_DEDUCTION_SINGLE, value: 20000 }],
};

/** The catalog parameters the bill's provisions name, with their catalog IDs. */
const parametersRoute = (url: URL) =>
  jsonResponse({
    status: 'ok',
    message: null,
    result: catalogParametersResult(url.searchParams.getAll('name')),
  });

/** The JSON bodies of the requests the stub received for a path. */
async function bodiesTo(fetchStub: ReturnType<typeof stubPublicApiFetch>, path: string) {
  const requests = fetchStub.mock.calls
    .map(([input]) => input as Request)
    .filter((request) => publicApiPathOf(new URL(request.url)) === path);
  return Promise.all(requests.map((request) => request.clone().json()));
}

describe('useV2BillEconomy', () => {
  beforeEach(async () => {
    forgetComparisonReports();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a state bill then its v2 policy runs against current law in its state's catalog region", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/model-catalog/parameters': parametersRoute,
      '/v2/policies': () => jsonResponse(v2ItemEnvelope({ id: V2_REFORM_POLICY_ID }), 201),
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2EconomyReport()), 201),
    });

    // When
    const { result } = renderHook(() => useV2BillEconomy(CALIFORNIA_BILL), {
      wrapper: v3Wrapper(),
    });

    // Then
    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(await bodiesTo(fetchStub, '/v2/reports')).toEqual([
      {
        kind: 'economy',
        country_id: 'us',
        year: Number(CURRENT_YEAR),
        region_code: 'state/ca',
        baseline: {},
        reform: { policy_id: V2_REFORM_POLICY_ID },
        include_cliffs: false,
      },
    ]);
    const [policyBody] = await bodiesTo(fetchStub, '/v2/policies');
    expect(policyBody.tax_benefit_model_id).toBe(TEST_TAX_BENEFIT_MODEL_ID);
    expect(policyBody.parameter_values[0].parameter_id).toBe(STANDARD_DEDUCTION_SINGLE_ID);
    expect(result.current).toMatchObject({
      reformPolicyId: V2_REFORM_POLICY_ID,
      baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
      region: 'state/ca',
      year: CURRENT_YEAR,
    });
    expect(result.current.output).not.toBeNull();
  });

  test("given the bill's report is complete then the report is answered with its results", async () => {
    // Given
    stubPublicApiFetch({
      '/v2/model-catalog/parameters': parametersRoute,
      '/v2/policies': () => jsonResponse(v2ItemEnvelope({ id: V2_REFORM_POLICY_ID }), 201),
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2EconomyReport()), 201),
    });

    // When
    const { result } = renderHook(() => useV2BillEconomy(CALIFORNIA_BILL), {
      wrapper: v3Wrapper(),
    });

    // Then
    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(result.current.report).toEqual(v2EconomyReport());
  });

  test("given the bill's report still calculates then when its run was made is answered", async () => {
    // Given
    const running = v2RunningEconomyReport();
    stubPublicApiFetch({
      '/v2/model-catalog/parameters': parametersRoute,
      '/v2/policies': () => jsonResponse(v2ItemEnvelope({ id: V2_REFORM_POLICY_ID }), 201),
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(running), 201),
    });

    // When
    const { result } = renderHook(() => useV2BillEconomy(CALIFORNIA_BILL), {
      wrapper: v3Wrapper(),
    });

    // Then
    await waitFor(() => expect(result.current.startedAt).toBe(Date.parse(running.run!.created_at)));
    expect(result.current.status).toBe('pending');
  });

  test('given the report is refused then the bill says its full results failed, with why', async () => {
    // Given
    stubPublicApiFetch({
      '/v2/model-catalog/parameters': parametersRoute,
      '/v2/policies': () => jsonResponse(v2ItemEnvelope({ id: V2_REFORM_POLICY_ID }), 201),
      '/v2/reports': () => jsonResponse(v2ErrorBody('No region state/ca in this catalog'), 422),
    });

    // When
    const { result } = renderHook(() => useV2BillEconomy(CALIFORNIA_BILL), {
      wrapper: v3Wrapper(),
    });

    // Then
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.message).toBe('No region state/ca in this catalog');
  });

  test('given the run is not asked for then nothing is sent', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({ '/v2/model-catalog/parameters': parametersRoute });

    // When
    renderHook(() => useV2BillEconomy(CALIFORNIA_BILL, { enabled: false }), {
      wrapper: v3Wrapper(),
    });

    // Then
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(
      fetchStub.mock.calls.filter(([input]) => (input as Request).method === 'POST')
    ).toHaveLength(0);
  });
});

describe('useBillEconomy after the switch', () => {
  test('given V3_API_ROUTES v2 then the bill page scores bills on the v2 routes', () => {
    expect(useBillEconomy).toBe(useV2BillEconomy);
  });
});
