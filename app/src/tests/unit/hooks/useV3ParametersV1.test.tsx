import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useEnsureV3Parameters, useLoadV3Parameters } from '@/hooks/useV3Parameters';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

describe('useEnsureV3Parameters on the v1 routes', () => {
  beforeEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given the whole metadata loaded then every parameter is ready, with no request', () => {
    // Given
    const fetchStub = stubPublicApiFetch();
    seedDeductionMetadata();

    // When
    const { result } = renderHook(() => useEnsureV3Parameters(['gov.irs.anything']), {
      wrapper: v3Wrapper(),
    });

    // Then
    expect(result.current.status).toBe('ready');
    expect(fetchStub).not.toHaveBeenCalled();
  });

  test('given the load function then it answers null at once, with no request', () => {
    const fetchStub = stubPublicApiFetch();
    seedDeductionMetadata();
    const { result } = renderHook(() => useLoadV3Parameters(), { wrapper: v3Wrapper() });

    expect(result.current(['gov.irs.anything'])).toBeNull();
    expect(fetchStub).not.toHaveBeenCalled();
  });
});
