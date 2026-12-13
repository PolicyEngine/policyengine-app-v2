import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
  US_INCOME_ELASTICITY_ID,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { errorResponse } from '@/tests/fixtures/api/v2UserMocks';
import {
  seedV2ModelCatalog,
  testQueryClient,
  v3Wrapper,
} from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const DYNAMIC_PARAMETERS_PATH = '/v2/model-catalog/dynamic-parameters';

const answerUsCategory = () => jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT));

describe('useV3ModelAssumptions with v3 on the v2 routes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('given the catalog version has model assumptions', () => {
    let fetchStub: ReturnType<typeof stubPublicApiFetch>;
    beforeEach(async () => {
      fetchStub = stubPublicApiFetch({ [DYNAMIC_PARAMETERS_PATH]: answerUsCategory });
      await seedV2ModelCatalog();
    });

    test('then they load once for the catalog version, with their catalog IDs', async () => {
      // Given
      const queryClient = testQueryClient();

      // When
      const first = renderHook(() => useV3ModelAssumptions(), { wrapper: v3Wrapper(queryClient) });
      expect(first.result.current.status).toBe('loading');
      await waitFor(() => expect(first.result.current.status).toBe('ready'));
      const second = renderHook(() => useV3ModelAssumptions(), {
        wrapper: v3Wrapper(queryClient),
      });

      // Then
      expect(second.result.current.status).toBe('ready');
      const requests = requestsTo(fetchStub, DYNAMIC_PARAMETERS_PATH);
      expect(requests).toHaveLength(1);
      expect(requests[0].searchParams.get('policyengine_version')).toBe(TEST_POLICYENGINE_VERSION);
      expect(first.result.current.catalog.parameterIds[US_INCOME_ELASTICITY]).toBe(
        US_INCOME_ELASTICITY_ID
      );
      expect(first.result.current.catalog.addablePaths.has(US_INCOME_ELASTICITY)).toBe(true);
    });
  });

  describe('given the model catalog failed to load', () => {
    let fetchStub: ReturnType<typeof stubPublicApiFetch>;
    beforeEach(async () => {
      fetchStub = stubPublicApiFetch({
        '/v2/model-catalog': () => errorResponse(503, 'Model catalog unavailable'),
        [DYNAMIC_PARAMETERS_PATH]: answerUsCategory,
      });
      await seedV2ModelCatalog();
    });

    test('then the status is error and the category is not requested', async () => {
      const { result } = renderHook(() => useV3ModelAssumptions(), { wrapper: v3Wrapper() });

      await waitFor(() => expect(result.current.status).toBe('error'));
      expect(result.current.catalog.addablePaths.size).toBe(0);
      expect(requestsTo(fetchStub, DYNAMIC_PARAMETERS_PATH)).toHaveLength(0);
    });
  });

  describe('given the request fails', () => {
    let failing = true;
    beforeEach(async () => {
      failing = true;
      stubPublicApiFetch({
        [DYNAMIC_PARAMETERS_PATH]: () =>
          failing ? errorResponse(503, 'Catalog version unavailable') : answerUsCategory(),
      });
      await seedV2ModelCatalog();
    });

    test('then the status is error with its message, and retrying loads them', async () => {
      // When
      const { result } = renderHook(() => useV3ModelAssumptions(), { wrapper: v3Wrapper() });
      await waitFor(() => expect(result.current.status).toBe('error'));

      // Then
      expect(result.current.message).toContain('Catalog version unavailable');
      expect(result.current.catalog.addablePaths.size).toBe(0);
      failing = false;
      await act(async () => {
        await result.current.retry();
      });
      await waitFor(() => expect(result.current.status).toBe('ready'));
      expect(result.current.catalog.addablePaths.has(US_INCOME_ELASTICITY)).toBe(true);
    });
  });
});
