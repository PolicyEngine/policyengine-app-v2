import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useV3SearchCatalog } from '@/hooks/useV3SearchCatalog';
import { terminateSearchCatalogWorkers } from '@/libs/flagship/searchCatalogWorker';
import { buildV2SearchCatalog, todayIsoDate } from '@/libs/flagship/v2ParameterSearch';
import { DEFAULT_SEARCH_FILTERS, searchParametersWidening } from '@/libs/parameterSearch';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { US_SEARCH_FILE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { withPageCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
import { MockSearchWorker } from '@/tests/fixtures/hooks/parameterSearchWorker';
import { seedV2ModelCatalog, v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const SEARCH_FILE_PATH = '/v2/parameters/search-file';
const SEARCH_QUERY = 'standard deduction';

describe("the search catalog's worker", () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    fetchStub = stubPublicApiFetch({ [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE) });
    await seedV2ModelCatalog();
    MockSearchWorker.reset();
    MockSearchWorker.runsRealHandler = true;
    vi.stubGlobal('Worker', MockSearchWorker);
  });

  afterEach(() => {
    terminateSearchCatalogWorkers();
    MockSearchWorker.reset();
    vi.unstubAllGlobals();
  });

  test('given a worker that fails after build-catalog then the page builds from the kept bytes without a second request', async () => {
    // Given: Build's catalog, built in the worker
    const { result } = renderHook(() => useV3SearchCatalog(), {
      wrapper: withPageCatalogVersion(v3Wrapper()),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const { searcher } = result.current;
    if (searcher.kind !== 'worker') {
      throw new Error('Expected the catalog to search in its worker');
    }

    // When: the worker fails, as it would while building the index
    act(() => MockSearchWorker.instances[0].onerror?.());
    const answer = await searcher.worker.search({
      query: SEARCH_QUERY,
      filters: DEFAULT_SEARCH_FILTERS,
      limit: 10,
      usageCounts: new Map(),
    });

    // Then
    const reference = searchParametersWidening(
      buildV2SearchCatalog(US_SEARCH_FILE, todayIsoDate()).index,
      SEARCH_QUERY,
      10,
      DEFAULT_SEARCH_FILTERS
    );
    expect(answer.entries.map((entry) => entry.path)).toEqual(
      reference.entries.map((entry) => entry.path)
    );
    expect(answer.entries.length).toBeGreaterThan(0);
    expect(MockSearchWorker.instances[0].terminate).toHaveBeenCalled();
    expect(requestsTo(fetchStub, SEARCH_FILE_PATH)).toHaveLength(1);
  });

  test('given a worker that fails before its reply then the catalog is built on the page from the kept bytes', async () => {
    // Given: a worker that fails as soon as it receives the file
    MockSearchWorker.runsRealHandler = false;

    // When
    const { result } = renderHook(() => useV3SearchCatalog(), {
      wrapper: withPageCatalogVersion(v3Wrapper()),
    });
    await waitFor(() => expect(MockSearchWorker.instances[0]?.postMessage).toHaveBeenCalled());
    act(() => MockSearchWorker.instances[0].onerror?.());

    // Then
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.entries).toEqual(
      buildV2SearchCatalog(US_SEARCH_FILE, todayIsoDate()).entries
    );
    expect(requestsTo(fetchStub, SEARCH_FILE_PATH)).toHaveLength(1);
  });
});
