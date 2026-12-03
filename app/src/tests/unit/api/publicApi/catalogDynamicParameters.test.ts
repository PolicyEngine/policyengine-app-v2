import { describe, expect, test, vi } from 'vitest';
import { fetchCatalogDynamicParameters } from '@/api/publicApi/catalogDynamicParameters';
import { createPublicApiClient } from '@/api/publicApi/client';
import {
  dynamicParametersBody,
  US_AIME_LOOKBACK_YEARS,
  US_CAPITAL_GAINS_ELASTICITY,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
  US_INCOME_ELASTICITY_ID,
  US_ITEMIZATION_BRANCH,
  US_MARGINAL_RATE_DELTA,
  US_MARGINAL_RATE_DELTA_ID,
  US_SETTABLE_ASSUMPTIONS,
  US_SUBSTITUTION_ELASTICITY,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { errorResponse, TEST_API_BASE } from '@/tests/fixtures/api/v2UserMocks';

function clientReturning(response: () => Response) {
  const fetchMock = vi.fn(async (_request: Request) => response());
  const client = createPublicApiClient({
    baseUrl: TEST_API_BASE,
    fetchImpl: fetchMock as unknown as typeof fetch,
  });
  return { client, fetchMock };
}

function usCategoryClient() {
  return clientReturning(() => jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)));
}

describe('fetchCatalogDynamicParameters', () => {
  test('given a catalog version then one request asks for its whole model-assumption category', async () => {
    // Given
    const { client, fetchMock } = usCategoryClient();

    // When
    await fetchCatalogDynamicParameters('us', TEST_POLICYENGINE_VERSION, client);

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe(
      `${TEST_API_BASE}/v2/model-catalog/dynamic-parameters?country_id=us&policyengine_version=${TEST_POLICYENGINE_VERSION}`
    );
  });

  test('given parameters a dynamic may not set then only the settable ones load', async () => {
    // Given: one parameter with both flags off, one with null flags.
    const { client } = usCategoryClient();

    // When
    const loaded = await fetchCatalogDynamicParameters('us', TEST_POLICYENGINE_VERSION, client);

    // Then
    expect(Object.keys(loaded.parameterIds).sort()).toEqual([...US_SETTABLE_ASSUMPTIONS].sort());
    expect(loaded.parameters[US_ITEMIZATION_BRANCH]).toBeUndefined();
    expect(loaded.parameters[US_AIME_LOOKBACK_YEARS]).toBeUndefined();
  });

  test('given an assumption settable through one flag then it loads', async () => {
    const { client } = usCategoryClient();

    const loaded = await fetchCatalogDynamicParameters('us', TEST_POLICYENGINE_VERSION, client);

    expect(loaded.parameters[US_SUBSTITUTION_ELASTICITY]).toMatchObject({
      economy: true,
      household: false,
    });
    expect(loaded.parameters[US_CAPITAL_GAINS_ELASTICITY]).toMatchObject({
      economy: false,
      household: true,
    });
  });

  test('given an assumption then it loads with its catalog ID, label and dated values', async () => {
    const { client } = usCategoryClient();

    const loaded = await fetchCatalogDynamicParameters('us', TEST_POLICYENGINE_VERSION, client);

    expect(loaded.policyengineVersion).toBe(TEST_POLICYENGINE_VERSION);
    expect(loaded.parameterIds[US_INCOME_ELASTICITY]).toBe(US_INCOME_ELASTICITY_ID);
    expect(loaded.parameters[US_INCOME_ELASTICITY]).toMatchObject({
      type: 'parameter',
      parameter: US_INCOME_ELASTICITY,
      label: 'Income elasticity of labor supply',
      description: 'Percent change in hours worked for a 1% change in income.',
      unit: '/1',
      values: { '0000-01-01': 0 },
    });
  });

  test('given a US top-level simulation parameter then it loads like the others', async () => {
    const { client } = usCategoryClient();

    const loaded = await fetchCatalogDynamicParameters('us', TEST_POLICYENGINE_VERSION, client);

    expect(loaded.parameterIds[US_MARGINAL_RATE_DELTA]).toBe(US_MARGINAL_RATE_DELTA_ID);
    expect(loaded.parameters[US_MARGINAL_RATE_DELTA]).toMatchObject({
      type: 'parameter',
      values: { '0000-01-01': 1000 },
    });
  });

  test('given node labels then each node above an assumption has its label, or v1 fallback label without one', async () => {
    const { client } = usCategoryClient();

    const loaded = await fetchCatalogDynamicParameters('us', TEST_POLICYENGINE_VERSION, client);

    expect(loaded.parameters['gov.simulation.labor_supply_responses']).toEqual({
      type: 'parameterNode',
      parameter: 'gov.simulation.labor_supply_responses',
      label: 'Labor supply responses',
    });
    expect(loaded.parameters['gov.simulation'].label).toBe('simulation');
    expect(loaded.parameters.simulation.label).toBe('simulation');
    expect(
      loaded.parameters['gov.simulation.labor_supply_responses.elasticities.substitution'].label
    ).toBe('substitution');
  });

  test('given a catalog version whose values are pruned then it rejects with the API status', async () => {
    const { client } = clientReturning(() => errorResponse(404, 'Catalog version pruned'));

    await expect(
      fetchCatalogDynamicParameters('us', TEST_POLICYENGINE_VERSION, client)
    ).rejects.toMatchObject({ status: 404 });
  });
});
