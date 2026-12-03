import { describe, expect, it, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import { createV2DynamicItem, fetchV2DynamicItem, parametersFromV2Dynamic } from '@/api/v2Dynamics';
import { FOREVER } from '@/constants';
import {
  US_INCOME_ELASTICITY,
  US_INCOME_ELASTICITY_ID,
  US_SUBSTITUTION_ELASTICITY,
  US_SUBSTITUTION_ELASTICITY_ID,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  TEST_TAX_BENEFIT_MODEL_ID,
  TEST_POLICYENGINE_VERSION,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  DYNAMIC_CATALOG,
  DYNAMIC_PARAMETER_IDS,
  INCOME_ELASTICITY_CHANGE,
  SUBSTITUTION_ELASTICITY_CHANGE,
  V2_DYNAMIC_ID,
  v2DynamicItem,
} from '@/tests/fixtures/api/savedDynamicMocks';
import { okResponse, TEST_API_BASE } from '@/tests/fixtures/api/v2UserMocks';

function testClient(fetchMock: ReturnType<typeof vi.fn>) {
  return createPublicApiClient({
    baseUrl: TEST_API_BASE,
    fetchImpl: fetchMock as unknown as typeof fetch,
  });
}

describe('createV2DynamicItem', () => {
  it('given dynamic parameters then POST /v2/dynamics names their catalog UUIDs at UTC midnight', async () => {
    // Given
    const fetchMock = vi.fn().mockResolvedValue(okResponse({ item: v2DynamicItem() }, 201));

    // When
    const dynamic = await createV2DynamicItem(
      'us',
      [INCOME_ELASTICITY_CHANGE, SUBSTITUTION_ELASTICITY_CHANGE],
      DYNAMIC_CATALOG,
      DYNAMIC_PARAMETER_IDS,
      undefined,
      testClient(fetchMock)
    );

    // Then
    expect(dynamic.id).toBe(V2_DYNAMIC_ID);
    const request = fetchMock.mock.calls[0][0] as Request;
    const url = new URL(request.url);
    expect(request.method).toBe('POST');
    expect(url.pathname).toBe('/v2/dynamics');
    expect(url.searchParams.get('country_id')).toBe('us');
    expect(url.searchParams.get('policyengine_version')).toBe(TEST_POLICYENGINE_VERSION);
    expect(await request.json()).toEqual({
      country_id: 'us',
      tax_benefit_model_id: TEST_TAX_BENEFIT_MODEL_ID,
      parameter_values: [
        {
          parameter_id: US_INCOME_ELASTICITY_ID,
          value: -0.05,
          start_date: '2026-01-01T00:00:00Z',
          end_date: '2100-12-31T00:00:00Z',
        },
        {
          parameter_id: US_SUBSTITUTION_ELASTICITY_ID,
          value: 0.25,
          start_date: '2026-01-01T00:00:00Z',
          end_date: '2100-12-31T00:00:00Z',
        },
      ],
    });
  });

  it('given values API v2 already stores then the stored dynamic is answered', async () => {
    // Given
    const fetchMock = vi.fn().mockResolvedValue(okResponse({ item: v2DynamicItem() }, 200));

    // When
    const dynamic = await createV2DynamicItem(
      'us',
      [INCOME_ELASTICITY_CHANGE],
      DYNAMIC_CATALOG,
      DYNAMIC_PARAMETER_IDS,
      undefined,
      testClient(fetchMock)
    );

    // Then
    expect(dynamic.id).toBe(V2_DYNAMIC_ID);
  });

  it('given a parameter that is not a dynamic parameter then nothing is sent, naming it', async () => {
    // Given
    const fetchMock = vi.fn();

    // When
    const creation = createV2DynamicItem(
      'us',
      [
        {
          name: 'gov.irs.credits.ctc.amount.base[0].amount',
          values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 3600 }],
        },
      ],
      DYNAMIC_CATALOG,
      DYNAMIC_PARAMETER_IDS,
      undefined,
      testClient(fetchMock)
    );

    // Then
    await expect(creation).rejects.toThrow(
      'gov.irs.credits.ctc.amount.base[0].amount is not a dynamic parameter'
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('given no values then nothing is sent, since API v2 refuses an empty dynamic', async () => {
    // Given
    const fetchMock = vi.fn();

    // When
    const creation = createV2DynamicItem(
      'us',
      [],
      DYNAMIC_CATALOG,
      DYNAMIC_PARAMETER_IDS,
      undefined,
      testClient(fetchMock)
    );

    // Then
    await expect(creation).rejects.toThrow('A dynamic needs at least one value');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('fetchV2DynamicItem', () => {
  it("given a dynamic's ID then GET /v2/dynamics/{id} reads it in the country", async () => {
    // Given
    const fetchMock = vi.fn().mockResolvedValue(okResponse({ item: v2DynamicItem() }));

    // When
    const dynamic = await fetchV2DynamicItem('us', V2_DYNAMIC_ID, testClient(fetchMock));

    // Then
    expect(dynamic.id).toBe(V2_DYNAMIC_ID);
    const request = fetchMock.mock.calls[0][0] as Request;
    const url = new URL(request.url);
    expect(request.method).toBe('GET');
    expect(url.pathname).toBe(`/v2/dynamics/${V2_DYNAMIC_ID}`);
    expect(url.searchParams.get('country_id')).toBe('us');
  });
});

describe('parametersFromV2Dynamic', () => {
  it('given a dynamic then each dynamic parameter lists its dated values', () => {
    expect(
      parametersFromV2Dynamic(
        v2DynamicItem(V2_DYNAMIC_ID, [
          {
            parameterId: US_SUBSTITUTION_ELASTICITY_ID,
            parameterName: US_SUBSTITUTION_ELASTICITY,
            value: 0.25,
          },
          {
            parameterId: US_INCOME_ELASTICITY_ID,
            parameterName: US_INCOME_ELASTICITY,
            value: -0.05,
          },
        ])
      )
    ).toEqual([SUBSTITUTION_ELASTICITY_CHANGE, INCOME_ELASTICITY_CHANGE]);
  });
});
