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
  US_MODEL_CATALOG_RESULT,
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

/** API v2's model catalog of the version a read names. */
function catalogAnswerFor(address: URL): Response {
  return jsonResponse(
    modelCatalogEnvelope({
      ...US_MODEL_CATALOG_RESULT,
      policyengine_version: address.searchParams.get('policyengine_version') ?? '',
    })
  );
}

/** Model loads that may end before a test stops a hook that loads without end. */
const ENDED_LOADS_LIMIT = 3;

/**
 * Counts the model loads that end, by the store's `loading` going from true
 * to false, and calls `onTooManyEndedLoads` once more than ENDED_LOADS_LIMIT
 * have ended.
 */
function countEndedLoads(onTooManyEndedLoads: () => void = () => undefined): {
  endedLoads: () => number;
  stopCounting: () => void;
} {
  let endedLoadCount = 0;
  let wasLoading = store.getState().metadata.loading;
  const stopCounting = store.subscribe(() => {
    const isLoading = store.getState().metadata.loading;
    if (wasLoading && !isLoading) {
      endedLoadCount += 1;
      if (endedLoadCount === ENDED_LOADS_LIMIT + 1) {
        onTooManyEndedLoads();
      }
    }
    wasLoading = isLoading;
  });
  return { endedLoads: () => endedLoadCount, stopCounting };
}

function waitMilliseconds(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function versionsRead(fetchStub: ReturnType<typeof stubPublicApiFetch>): (string | null)[] {
  return requestsTo(fetchStub, MODEL_CATALOG_PATH).map((address) =>
    address.searchParams.get('policyengine_version')
  );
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

  test('given a newer page version after the model catalog arrived then the newer version is read', async () => {
    // Given: a page whose model catalog is in
    const fetchStub = stubPublicApiFetch({ [MODEL_CATALOG_PATH]: catalogAnswerFor });
    store.dispatch(clearMetadata());
    const { rerender, unmount } = renderHook(
      ({ version }) => useFetchMetadata('us', 'v2', version),
      { wrapper: storeWrapper, initialProps: { version: TEST_POLICYENGINE_VERSION } }
    );
    await waitFor(() =>
      expect(selectV2CatalogVersion(store.getState())).toBe(TEST_POLICYENGINE_VERSION)
    );

    // When: the page's server names a newer version, as after a refresh
    rerender({ version: NEWER_PAGE_VERSION });

    // Then
    await waitFor(() => expect(selectV2CatalogVersion(store.getState())).toBe(NEWER_PAGE_VERSION));
    expect(versionsRead(fetchStub)).toEqual([TEST_POLICYENGINE_VERSION, NEWER_PAGE_VERSION]);
    unmount();
  });

  test('given a newer page version while a read runs then the newer version is read once that read ends', async () => {
    // Given: a model catalog read that hasn't answered yet
    let releaseFirstRead: () => void = () => undefined;
    let modelCatalogReadCount = 0;
    const fetchStub = stubPublicApiFetch({
      [MODEL_CATALOG_PATH]: (address) => {
        modelCatalogReadCount += 1;
        const answer = catalogAnswerFor(address);
        return modelCatalogReadCount === 1
          ? new Promise<Response>((resolve) => {
              releaseFirstRead = () => resolve(answer);
            })
          : answer;
      },
    });
    store.dispatch(clearMetadata());
    const { rerender, unmount } = renderHook(
      ({ version }) => useFetchMetadata('us', 'v2', version),
      { wrapper: storeWrapper, initialProps: { version: TEST_POLICYENGINE_VERSION } }
    );
    await waitFor(() => expect(modelCatalogReadCount).toBe(1));

    // When: the page's server names a newer version, then the first read ends
    rerender({ version: NEWER_PAGE_VERSION });
    releaseFirstRead();

    // Then
    await waitFor(() => expect(selectV2CatalogVersion(store.getState())).toBe(NEWER_PAGE_VERSION));
    expect(versionsRead(fetchStub)).toEqual([TEST_POLICYENGINE_VERSION, NEWER_PAGE_VERSION]);
    unmount();
  });

  test('given the model catalog read fails then it is not read again', async () => {
    // Given: API v2 refuses the model catalog read
    let modelCatalogReadCount = 0;
    const fetchStub = stubPublicApiFetch({
      [MODEL_CATALOG_PATH]: () => {
        modelCatalogReadCount += 1;
        return modelCatalogReadCount <= ANSWERED_READS
          ? jsonResponse({ detail: 'Unavailable' }, 503)
          : new Promise<Response>(() => {});
      },
    });
    store.dispatch(clearMetadata());
    const { endedLoads, stopCounting } = countEndedLoads();

    // When
    const { unmount } = renderHook(() => useFetchMetadata('us', 'v2', TEST_POLICYENGINE_VERSION), {
      wrapper: storeWrapper,
    });
    try {
      await waitFor(() => expect(endedLoads()).toBeGreaterThan(0));
      await waitMilliseconds(300);
    } finally {
      unmount();
      stopCounting();
    }

    // Then
    expect(versionsRead(fetchStub)).toEqual([TEST_POLICYENGINE_VERSION]);
    expect(store.getState().metadata.error).not.toBeNull();
  });

  test('given the page has no version then the model load is tried once', async () => {
    // Given: a page whose server could not read the version
    stubPublicApiFetch({});
    store.dispatch(clearMetadata());
    let isMounted = true;
    let stopHook: () => void = () => undefined;
    // A hook that loads without end never lets a timer run, so it is stopped
    // from the store's subscriber.
    const { endedLoads, stopCounting } = countEndedLoads(() => stopHook());

    // When
    const { unmount } = renderHook(() => useFetchMetadata('us', 'v2', undefined), {
      wrapper: storeWrapper,
    });
    stopHook = () => {
      if (isMounted) {
        isMounted = false;
        unmount();
      }
    };
    try {
      await waitFor(() => expect(endedLoads()).toBeGreaterThan(0));
      await waitMilliseconds(300);
    } finally {
      stopHook();
      stopCounting();
    }

    // Then
    expect(endedLoads()).toBe(1);
    expect(store.getState().metadata.error).not.toBeNull();
  });
});
