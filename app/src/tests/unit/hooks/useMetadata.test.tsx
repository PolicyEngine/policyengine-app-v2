import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useFetchMetadata } from '@/hooks/useMetadata';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  mockErrorState,
  mockInitialMetadataState,
  mockLoadedMetadataState,
  mockLoadingMetadataState,
  mockStateWithCurrentCountry,
  mockStateWithoutVersion,
  TEST_COUNTRY_CA,
  TEST_COUNTRY_UK,
  TEST_COUNTRY_US,
} from '@/tests/fixtures/hooks/useMetadataMocks';

// Mock must be before imports that use it
vi.mock('@/reducers/metadataReducer', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/reducers/metadataReducer')>();
  return {
    isMetadataLoadRunning: original.isMetadataLoadRunning,
    selectV2CatalogVersion: original.selectV2CatalogVersion,
    fetchMetadataThunk: vi.fn(
      (request: string | { countryId: string; routes: string; policyengineVersion?: string }) => {
        const thunk = () => ({ type: 'metadata/fetch/pending', meta: { arg: request } });
        // Record a v1 request as its country, as before, and a v2 one by its
        // routes, with the version it names.
        thunk.country =
          typeof request === 'string'
            ? request
            : `${request.countryId}:v2${request.policyengineVersion ? `@${request.policyengineVersion}` : ''}`;
        return thunk;
      }
    ),
    metadataRequest: (countryId: string, routes: string, policyengineVersion?: string) =>
      routes === 'v1' ? countryId : { countryId, routes, policyengineVersion },
    default: (state = {}) => state,
  };
});

// Track dispatched thunks
let dispatchedThunks: any[] = [];

/** A newer .py version than the store's model catalog's, as a page's server may name. */
const NEWER_PAGE_VERSION = '6.26.0';

// Helper to create test store and wrapper
const createTestSetup = (metadataState: any) => {
  dispatchedThunks = [];

  const store = configureStore({
    reducer: {
      metadata: () => metadataState,
      policy: () => ({}),
      simulation: () => ({}),
      population: () => ({}),
    },
  });

  // Intercept dispatch to track thunks
  const originalDispatch = store.dispatch;
  store.dispatch = ((action: any) => {
    if (typeof action === 'function' && action.country) {
      dispatchedThunks.push(action.country);
    }
    return originalDispatch(action);
  }) as any;

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );

  return { store, wrapper };
};

describe('useFetchMetadata', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dispatchedThunks = [];
  });

  test('given no metadata exists then fetches metadata for specified country', () => {
    // Given
    const { wrapper } = createTestSetup(mockInitialMetadataState);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_US), { wrapper });

    // Then
    expect(dispatchedThunks).toContain(TEST_COUNTRY_US);
  });

  test('given country parameter provided then fetches metadata for that country', () => {
    // Given
    const { wrapper } = createTestSetup(mockInitialMetadataState);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_UK), { wrapper });

    // Then
    expect(dispatchedThunks).toContain(TEST_COUNTRY_UK);
  });

  test('given metadata already exists for current country then does not fetch again', () => {
    // Given
    const { wrapper } = createTestSetup(mockLoadedMetadataState);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_US), { wrapper });

    // Then
    expect(dispatchedThunks).toHaveLength(0);
  });

  test('given metadata exists but country changes then fetches new metadata', () => {
    // Given
    const { wrapper } = createTestSetup(mockLoadedMetadataState);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_UK), { wrapper });

    // Then
    expect(dispatchedThunks).toContain(TEST_COUNTRY_UK);
  });

  test('given metadata has different country then fetches for new country', () => {
    // Given - metadata has US, but we request CA
    const { wrapper } = createTestSetup(mockStateWithCurrentCountry);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_CA), { wrapper });

    // Then
    expect(dispatchedThunks).toContain(TEST_COUNTRY_CA);
  });

  test('given metadata version is null then fetches metadata', () => {
    // Given
    const { wrapper } = createTestSetup(mockStateWithoutVersion);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_US), { wrapper });

    // Then
    expect(dispatchedThunks).toContain(TEST_COUNTRY_US);
  });

  test('given request for US when no metadata exists then fetches US metadata', () => {
    // Given
    const { wrapper } = createTestSetup(mockInitialMetadataState);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_US), { wrapper });

    // Then
    expect(dispatchedThunks).toContain(TEST_COUNTRY_US);
  });

  test('given request for UK when no metadata exists then fetches UK metadata', () => {
    // Given
    const { wrapper } = createTestSetup(mockInitialMetadataState);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_UK), { wrapper });

    // Then
    expect(dispatchedThunks).toContain(TEST_COUNTRY_UK);
  });

  test('given metadata fetch in progress then still fetches when version is null', () => {
    // Given
    const { wrapper } = createTestSetup(mockLoadingMetadataState);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_US), { wrapper });

    // Then - should still fetch because version is null even though loading
    expect(dispatchedThunks).toContain(TEST_COUNTRY_US);
  });

  test('given error in metadata state then attempts to fetch again', () => {
    // Given
    const { wrapper } = createTestSetup(mockErrorState);

    // When
    renderHook(() => useFetchMetadata(TEST_COUNTRY_US), { wrapper });

    // Then
    expect(dispatchedThunks).toContain(TEST_COUNTRY_US);
  });

  test('given country changes in props then handles re-render correctly', () => {
    // Given - metadata already loaded for US
    const { wrapper } = createTestSetup(mockLoadedMetadataState);
    const { rerender } = renderHook(({ country }) => useFetchMetadata(country), {
      wrapper,
      initialProps: { country: TEST_COUNTRY_US },
    });

    // When - change to UK which needs fetching
    dispatchedThunks = [];
    rerender({ country: TEST_COUNTRY_UK });

    // Then - should fetch UK metadata
    expect(dispatchedThunks).toContain(TEST_COUNTRY_UK);
  });

  test('given hook unmounts then cleanup occurs without errors', () => {
    // Given
    const { wrapper } = createTestSetup(mockInitialMetadataState);

    // When
    const { unmount } = renderHook(() => useFetchMetadata(TEST_COUNTRY_UK), { wrapper });

    // Verify dispatch was called before unmount
    expect(dispatchedThunks).toContain(TEST_COUNTRY_UK);

    // Then - unmount should not throw
    expect(() => unmount()).not.toThrow();
  });

  describe('metadata routes', () => {
    test('given v1 metadata loaded and v2 requested then the v2 routes are fetched', () => {
      // Given
      const { wrapper } = createTestSetup({ ...mockLoadedMetadataState, routes: 'v1' });

      // When
      renderHook(() => useFetchMetadata(mockLoadedMetadataState.currentCountry!, 'v2'), {
        wrapper,
      });

      // Then
      expect(dispatchedThunks).toEqual([`${mockLoadedMetadataState.currentCountry}:v2`]);
    });

    test("given the loaded model catalog is of another version than the page's then the page's version is read", () => {
      // Given: a page whose server now names a newer version than the store's
      const { wrapper } = createTestSetup({
        ...mockLoadedMetadataState,
        routes: 'v2',
        v2Catalog: {
          policyengineVersion: TEST_POLICYENGINE_VERSION,
          taxBenefitModelId: 'us-model',
        },
      });

      // When
      renderHook(
        () => useFetchMetadata(mockLoadedMetadataState.currentCountry!, 'v2', NEWER_PAGE_VERSION),
        { wrapper }
      );

      // Then
      expect(dispatchedThunks).toEqual([
        `${mockLoadedMetadataState.currentCountry}:v2@${NEWER_PAGE_VERSION}`,
      ]);
    });

    test("given the loaded model catalog is of the page's version then nothing is fetched", () => {
      // Given
      const { wrapper } = createTestSetup({
        ...mockLoadedMetadataState,
        routes: 'v2',
        v2Catalog: {
          policyengineVersion: TEST_POLICYENGINE_VERSION,
          taxBenefitModelId: 'us-model',
        },
      });

      // When
      renderHook(
        () =>
          useFetchMetadata(
            mockLoadedMetadataState.currentCountry!,
            'v2',
            TEST_POLICYENGINE_VERSION
          ),
        { wrapper }
      );

      // Then
      expect(dispatchedThunks).toEqual([]);
    });

    test('given v2 metadata loaded and v2 requested then nothing is fetched', () => {
      // Given
      const { wrapper } = createTestSetup({ ...mockLoadedMetadataState, routes: 'v2' });

      // When
      renderHook(() => useFetchMetadata(mockLoadedMetadataState.currentCountry!, 'v2'), {
        wrapper,
      });

      // Then
      expect(dispatchedThunks).toEqual([]);
    });
  });
});
