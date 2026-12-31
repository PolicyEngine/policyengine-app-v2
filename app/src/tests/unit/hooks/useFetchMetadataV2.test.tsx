import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { useFetchMetadata } from '@/hooks/useMetadata';
import { clearMetadata, selectV2CatalogVersion } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  modelCatalogEnvelope,
  TEST_POLICYENGINE_VERSION,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';

const MODEL_CATALOG_PATH = '/v2/model-catalog';

/** A newer .py version than the one the model catalog fixture names. */
const NEWER_PAGE_VERSION = '6.26.0';

/** Reads API v2 answers before it stops answering, so a repeated read can't run without end. */
const ANSWERED_READS = 3;

function storeWrapper({ children }: { children: ReactNode }) {
  return <Provider store={store}>{children}</Provider>;
}

describe('useFetchMetadata on the v2 routes', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given the model catalog's answer names another version than the page's then it is read once", async () => {
    // Given: API v2 answers a model catalog read with the fixture's version
    let modelCatalogReadCount = 0;
    const fetchStub = stubPublicApiFetch({
      [MODEL_CATALOG_PATH]: () => {
        modelCatalogReadCount += 1;
        return modelCatalogReadCount <= ANSWERED_READS
          ? jsonResponse(modelCatalogEnvelope())
          : new Promise<Response>(() => {});
      },
    });
    store.dispatch(clearMetadata());

    // When: a page whose server named a newer version loads the model
    const { unmount } = renderHook(() => useFetchMetadata('us', 'v2', NEWER_PAGE_VERSION), {
      wrapper: storeWrapper,
    });
    await waitFor(() => expect(modelCatalogReadCount).toBeGreaterThan(0));
    await new Promise((resolve) => {
      setTimeout(resolve, 300);
    });

    // Then
    const modelCatalogReads = requestsTo(fetchStub, MODEL_CATALOG_PATH);
    expect(modelCatalogReads).toHaveLength(1);
    expect(modelCatalogReads[0].searchParams.get('policyengine_version')).toBe(NEWER_PAGE_VERSION);
    expect(selectV2CatalogVersion(store.getState())).toBe(TEST_POLICYENGINE_VERSION);
    // Unmounted before the store is cleared, which would start another load.
    unmount();
  });
});
