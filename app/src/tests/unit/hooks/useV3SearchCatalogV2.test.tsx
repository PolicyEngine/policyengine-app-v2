import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  useV3SearchCatalog,
  useV3SearchFileInBackground,
  v2SearchCatalogKey,
  v2SearchFileBytesKey,
} from '@/hooks/useV3SearchCatalog';
import { terminateSearchCatalogWorkers } from '@/libs/flagship/searchCatalogWorker';
import { buildV2SearchCatalog, todayIsoDate } from '@/libs/flagship/v2ParameterSearch';
import { createParameterSearchIndex } from '@/libs/parameterSearch';
import { clearMetadata, fetchMetadataThunk, metadataRequest } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  searchFileByteLength,
  STANDARD_DEDUCTION_SINGLE,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { withPageCatalogVersion } from '@/tests/fixtures/contexts/pageCatalogVersionMocks';
import { MockSearchWorker } from '@/tests/fixtures/hooks/parameterSearchWorker';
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

/**
 * Records, for each search index built, whether a mock worker's handler built it. Hoisted with
 * the mock, because modules build an index when they load, before this file's own declarations run.
 */
const indexBuilds = vi.hoisted(() => ({
  inWorker: [] as boolean[],
  isHandlerRunning: (): boolean => false,
}));
vi.mock('@/libs/parameterSearch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/libs/parameterSearch')>();
  return {
    ...actual,
    createParameterSearchIndex: vi.fn(
      (...args: Parameters<typeof actual.createParameterSearchIndex>) => {
        indexBuilds.inWorker.push(indexBuilds.isHandlerRunning());
        return actual.createParameterSearchIndex(...args);
      }
    ),
  };
});

const SEARCH_FILE_PATH = '/v2/parameters/search-file';
const MODEL_CATALOG_PATH = '/v2/model-catalog';

/** A v3 page whose server read the catalog version, as every page under /{countryId}/ is. */
function v3PageWrapper(queryClient?: ReturnType<typeof testQueryClient>) {
  return withPageCatalogVersion(v3Wrapper(queryClient), TEST_POLICYENGINE_VERSION);
}

describe('useV3SearchCatalog with v3 on the v2 routes', () => {
  afterEach(() => {
    // Without a Worker each catalog version's connection builds on the page for good.
    terminateSearchCatalogWorkers();
    vi.unstubAllGlobals();
  });

  describe('given the search file is published', () => {
    let fetchStub: ReturnType<typeof stubPublicApiFetch>;
    beforeEach(async () => {
      fetchStub = stubPublicApiFetch({ [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE) });
      await seedV2ModelCatalog();
    });

    test('then the file loads once, for the catalog version', async () => {
      const { result } = renderHook(() => useV3SearchCatalog(), { wrapper: v3PageWrapper() });

      expect(result.current.status).toBe('loading');
      await waitFor(() => expect(result.current.status).toBe('ready'));
      const requests = requestsTo(fetchStub, SEARCH_FILE_PATH);
      expect(requests).toHaveLength(1);
      expect(requests[0].searchParams.get('policyengine_version')).toBe(TEST_POLICYENGINE_VERSION);
      expect(result.current.addablePaths.has(STANDARD_DEDUCTION_SINGLE)).toBe(true);
      expect(result.current.labelFor('gov.irs.deductions.standard')).toBe('Standard deduction');
    });
  });

  describe('given the model catalog has not arrived', () => {
    let fetchStub: ReturnType<typeof stubPublicApiFetch>;
    beforeEach(() => {
      fetchStub = stubPublicApiFetch({
        [MODEL_CATALOG_PATH]: () => new Promise<Response>(() => {}),
        [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE),
      });
      store.dispatch(clearMetadata());
      void store.dispatch(
        fetchMetadataThunk(metadataRequest('us', 'v2', TEST_POLICYENGINE_VERSION))
      );
    });

    afterEach(() => {
      store.dispatch(clearMetadata());
    });

    test("given the page's version then the search file starts before the model catalog arrives", async () => {
      // When: a v3 page renders, starting the file behind it as WorkspaceLayout does
      const { result } = renderHook(
        () => {
          useV3SearchFileInBackground();
          return useV3SearchCatalog();
        },
        { wrapper: v3PageWrapper() }
      );

      // Then
      await waitFor(() => expect(result.current.status).toBe('ready'));
      expect(store.getState().metadata.version).toBeNull();
      const searchFileRequests = requestsTo(fetchStub, SEARCH_FILE_PATH);
      expect(searchFileRequests).toHaveLength(1);
      expect(searchFileRequests[0].searchParams.get('policyengine_version')).toBe(
        TEST_POLICYENGINE_VERSION
      );
      expect(store.getState().metadata.loading).toBe(true);
    });
  });

  describe('given the file has not arrived', () => {
    beforeEach(async () => {
      stubPublicApiFetch({ [SEARCH_FILE_PATH]: () => new Promise<Response>(() => {}) });
      await seedV2ModelCatalog();
    });

    test('then nothing is offered yet', () => {
      const { result } = renderHook(() => useV3SearchCatalog(), { wrapper: v3PageWrapper() });

      expect(result.current.status).toBe('loading');
      expect(result.current.entries).toEqual([]);
      expect(result.current.addablePaths.size).toBe(0);
    });
  });

  describe('given the file fails once', () => {
    let fetchStub: ReturnType<typeof stubPublicApiFetch>;
    beforeEach(async () => {
      let attempts = 0;
      fetchStub = stubPublicApiFetch({
        [SEARCH_FILE_PATH]: () => {
          attempts += 1;
          return attempts === 1
            ? jsonResponse({ status: 'error', message: 'No search file' }, 503)
            : jsonResponse(US_SEARCH_FILE);
        },
      });
      await seedV2ModelCatalog();
    });

    test('then the status says so and retry asks again', async () => {
      // Given
      const { result } = renderHook(() => useV3SearchCatalog(), { wrapper: v3PageWrapper() });
      await waitFor(() => expect(result.current.status).toBe('error'));

      // When
      act(() => {
        result.current.retry();
      });

      // Then
      await waitFor(() => expect(result.current.status).toBe('ready'));
      expect(requestsTo(fetchStub, SEARCH_FILE_PATH)).toHaveLength(2);
    });
  });
});

describe('useV3SearchCatalog with v3 on the v2 routes and a search worker', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    fetchStub = stubPublicApiFetch({ [SEARCH_FILE_PATH]: () => jsonResponse(US_SEARCH_FILE) });
    await seedV2ModelCatalog();
    MockSearchWorker.reset();
    MockSearchWorker.runsRealHandler = true;
    vi.stubGlobal('Worker', MockSearchWorker);
    indexBuilds.isHandlerRunning = () => MockSearchWorker.handlerRunning;
    indexBuilds.inWorker.length = 0;
  });

  afterEach(() => {
    terminateSearchCatalogWorkers();
    MockSearchWorker.reset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.mocked(createParameterSearchIndex).mockClear();
  });

  test("given the reply then entriesByPath, addablePaths and labelFor equal buildV2SearchCatalog's for US_SEARCH_FILE", async () => {
    // When
    const { result } = renderHook(() => useV3SearchCatalog(), { wrapper: v3PageWrapper() });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    // Then: the reply came from the worker, not from a build on the page
    expect(MockSearchWorker.instances).toHaveLength(1);
    expect(MockSearchWorker.instances[0].postMessage.mock.calls[0][0].type).toBe('build-catalog');
    const reference = buildV2SearchCatalog(US_SEARCH_FILE, todayIsoDate());
    expect(result.current.entries).toEqual(reference.entries);
    expect([...result.current.entriesByPath]).toEqual([...reference.entriesByPath]);
    expect([...result.current.addablePaths]).toEqual([...reference.addablePaths]);
    const folders = Object.entries(reference.collection).filter(
      ([, item]) => item.type === 'parameterNode'
    );
    expect(folders.length).toBeGreaterThan(0);
    for (const [folderPath, folder] of folders) {
      expect(result.current.labelFor(folderPath), folderPath).toBe(folder.label ?? null);
    }
  });

  test('given the v2 routes and a worker then the page builds no search index', async () => {
    // When
    const { result } = renderHook(() => useV3SearchCatalog(), { wrapper: v3PageWrapper() });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(indexBuilds.inWorker).toHaveLength(1));

    // Then: the one index is the worker's
    expect(indexBuilds.inWorker).toEqual([true]);
    expect(result.current.searcher.kind).toBe('worker');
  });

  test("given bytes downloaded in the background then Build's catalog reads them without a second request and transfers a copy", async () => {
    // Given: a page without search downloaded the file behind it
    const queryClient = testQueryClient();
    const background = renderHook(() => useV3SearchFileInBackground(), {
      wrapper: v3PageWrapper(queryClient),
    });
    const bytesKey = v2SearchFileBytesKey('us', TEST_POLICYENGINE_VERSION);
    await waitFor(() => expect(queryClient.getQueryData(bytesKey)).toBeDefined());
    const keptBytes = queryClient.getQueryData<ArrayBuffer>(bytesKey)!;
    background.unmount();

    // When: Build opens
    const { result } = renderHook(() => useV3SearchCatalog(), {
      wrapper: v3PageWrapper(queryClient),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    // Then
    expect(requestsTo(fetchStub, SEARCH_FILE_PATH)).toHaveLength(1);
    const [buildRequest, transfer] = MockSearchWorker.instances[0].postMessage.mock.calls[0];
    expect(buildRequest.type).toBe('build-catalog');
    expect(transfer).toHaveLength(1);
    expect(transfer![0]).not.toBe(keptBytes);
    expect(queryClient.getQueryData(bytesKey)).toBe(keptBytes);
    expect(keptBytes.byteLength).toBe(searchFileByteLength(US_SEARCH_FILE));
  });

  test("given Build's catalog then the app's query normalizer skips it and the kept bytes", async () => {
    // Given
    const queryClient = testQueryClient();

    // When
    const { result } = renderHook(() => useV3SearchCatalog(), {
      wrapper: v3PageWrapper(queryClient),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    // Then: @normy/react-query, which the app wraps the query client in, walks every
    // object in a query's data unless its meta says `normalize: false`
    const queryCache = queryClient.getQueryCache();
    const catalogQuery = queryCache.find({
      queryKey: v2SearchCatalogKey('us', TEST_POLICYENGINE_VERSION, todayIsoDate()),
    });
    const bytesQuery = queryCache.find({
      queryKey: v2SearchFileBytesKey('us', TEST_POLICYENGINE_VERSION),
    });
    expect(catalogQuery?.meta?.normalize).toBe(false);
    expect(bytesQuery?.meta?.normalize).toBe(false);
  });

  test('given a file in another format then Build shows the format message and retry reads the file again', async () => {
    // Given: the first answer is a format 1 file, the second today's format
    let attempts = 0;
    fetchStub = stubPublicApiFetch({
      [SEARCH_FILE_PATH]: () => {
        attempts += 1;
        return jsonResponse(attempts === 1 ? { ...US_SEARCH_FILE, format: 1 } : US_SEARCH_FILE);
      },
    });
    const { result } = renderHook(() => useV3SearchCatalog(), { wrapper: v3PageWrapper() });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.message).toContain('search file format 1');

    // When
    act(() => {
      result.current.retry();
    });

    // Then
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(requestsTo(fetchStub, SEARCH_FILE_PATH)).toHaveLength(2);
  });

  test("given a Build visit on a later day then the catalog is built for that day and the earlier day's is dropped", async () => {
    // Given: a Build visit late on 2026-12-31 (UTC)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T23:30:00Z'));
    const queryClient = testQueryClient();
    const firstVisit = renderHook(() => useV3SearchCatalog(), {
      wrapper: v3PageWrapper(queryClient),
    });
    await waitFor(() => expect(firstVisit.result.current.status).toBe('ready'));
    firstVisit.unmount();

    // When: Build opens again after midnight
    vi.setSystemTime(new Date('2027-01-01T00:30:00Z'));
    const laterVisit = renderHook(() => useV3SearchCatalog(), {
      wrapper: v3PageWrapper(queryClient),
    });
    await waitFor(() => expect(laterVisit.result.current.status).toBe('ready'));

    // Then
    const buildDates = MockSearchWorker.instances
      .flatMap((worker) => worker.postMessage.mock.calls.map(([message]) => message))
      .filter((message) => message.type === 'build-catalog')
      .map((message) => message.date);
    expect(buildDates).toEqual(['2026-12-31', '2027-01-01']);
    expect(
      queryClient.getQueryCache().findAll({ queryKey: ['v2-parameter-search-catalog'] })
    ).toHaveLength(1);
    expect(requestsTo(fetchStub, SEARCH_FILE_PATH)).toHaveLength(1);
  });

  test("given a Build page open across midnight then a component mounted after midnight shares the page's catalog", async () => {
    // Given: Build opened late on 2026-12-31 (UTC) and still open
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T23:30:00Z'));
    const queryClient = testQueryClient();
    const pageCatalog = renderHook(() => useV3SearchCatalog(), {
      wrapper: v3PageWrapper(queryClient),
    });
    await waitFor(() => expect(pageCatalog.result.current.status).toBe('ready'));

    // When: another component on the page mounts after midnight
    vi.setSystemTime(new Date('2027-01-01T00:30:00Z'));
    const laterComponent = renderHook(() => useV3SearchCatalog(), {
      wrapper: v3PageWrapper(queryClient),
    });
    const atMount = laterComponent.result.current;
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Then: it shows the page's catalog from its first render, and nothing is built again
    expect(atMount.status).toBe('ready');
    expect(atMount.entries).toBe(pageCatalog.result.current.entries);
    expect(laterComponent.result.current.entries).toBe(pageCatalog.result.current.entries);
    const buildDates = MockSearchWorker.instances
      .flatMap((worker) => worker.postMessage.mock.calls.map(([message]) => message))
      .filter((message) => message.type === 'build-catalog')
      .map((message) => message.date);
    expect(buildDates).toEqual(['2026-12-31']);
  });

  test('given Ask then the page builds the catalog from the bytes and starts no worker', async () => {
    // When
    const { result } = renderHook(() => useV3SearchCatalog({ onMainThread: true }), {
      wrapper: v3PageWrapper(),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    // Then
    expect(MockSearchWorker.instances).toHaveLength(0);
    expect(result.current.searcher.kind).toBe('index');
    const reference = buildV2SearchCatalog(US_SEARCH_FILE, todayIsoDate());
    expect(result.current.entries).toEqual(reference.entries);
    expect(requestsTo(fetchStub, SEARCH_FILE_PATH)).toHaveLength(1);
  });
});
