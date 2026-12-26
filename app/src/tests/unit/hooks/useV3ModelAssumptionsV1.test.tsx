import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 before the switch: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

describe('useV3ModelAssumptions with v3 on the v1 routes', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;
  beforeEach(() => {
    fetchStub = stubPublicApiFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given the v1 routes then no category is requested and no assumption is offered', () => {
    // When
    const { result } = renderHook(() => useV3ModelAssumptions(), { wrapper: v3Wrapper() });

    // Then
    expect(result.current.status).toBe('ready');
    expect(result.current.catalog.addablePaths.size).toBe(0);
    expect(requestsTo(fetchStub, '/v2/model-catalog/dynamic-parameters')).toHaveLength(0);
  });
});
