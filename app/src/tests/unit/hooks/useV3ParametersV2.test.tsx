import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useEnsureV3Parameters, useLoadV3Parameters } from '@/hooks/useV3Parameters';
import { clearMetadata, fetchMetadataThunk, metadataRequest } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  catalogParametersResult,
  STANDARD_DEDUCTION_SINGLE_ID,
  UNKNOWN_PARAMETER,
} from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  holdFirstRequest,
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  STANDARD_DEDUCTION_JOINT,
  STANDARD_DEDUCTION_SINGLE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import {
  retryingTestQueryClient,
  seedV2ModelCatalog,
  testQueryClient,
  v3Wrapper,
} from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const PARAMETERS_PATH = '/v2/model-catalog/parameters';

function answerCatalogParameters(url: URL) {
  return jsonResponse({
    status: 'ok',
    message: null,
    result: catalogParametersResult(url.searchParams.getAll('name')),
  });
}

describe('useEnsureV3Parameters with v3 on the v2 routes', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: answerCatalogParameters });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given parameters not yet loaded then they load in one request, values and all', async () => {
    // When
    const { result } = renderHook(
      () => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE, STANDARD_DEDUCTION_JOINT]),
      { wrapper: v3Wrapper() }
    );

    // Then
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1);
    const { parameters, v2ParameterIds } = store.getState().metadata;
    expect(parameters[STANDARD_DEDUCTION_SINGLE].values).toEqual({
      '0000-01-01': 12000,
      '2025-01-01': 15000,
    });
    expect(parameters['gov.irs.deductions.standard'].label).toBe('Standard deduction');
    expect(v2ParameterIds?.[STANDARD_DEDUCTION_SINGLE]).toBe(STANDARD_DEDUCTION_SINGLE_ID);
  });

  test('given parameters already loaded then nothing is asked for again', async () => {
    // Given
    const first = renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(),
    });
    await waitFor(() => expect(first.result.current.status).toBe('ready'));

    // When
    const { result } = renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(),
    });

    // Then
    expect(result.current.status).toBe('ready');
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1);
  });

  test('given a name the catalog version does not have then it counts as loaded, once', async () => {
    const { result, rerender } = renderHook(() => useEnsureV3Parameters([UNKNOWN_PARAMETER]), {
      wrapper: v3Wrapper(),
    });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    rerender();
    expect(store.getState().metadata.v2MissingParameterNames).toContain(UNKNOWN_PARAMETER);
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1);
  });

  test('given no names then it is ready at once', () => {
    const { result } = renderHook(() => useEnsureV3Parameters([]), { wrapper: v3Wrapper() });

    expect(result.current.status).toBe('ready');
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(0);
  });

  test('given a failed request then the status says so and retry asks again', async () => {
    // Given
    let attempts = 0;
    fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) => {
        attempts += 1;
        return attempts === 1
          ? jsonResponse({ status: 'error', message: 'Unavailable' }, 503)
          : answerCatalogParameters(url);
      },
    });
    const { result } = renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(),
    });
    await waitFor(() => expect(result.current.status).toBe('error'));

    // When
    act(() => {
      result.current.retry();
    });

    // Then
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });
});

describe('useLoadV3Parameters with v3 on the v2 routes', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: answerCatalogParameters });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given names then the returned load resolves once they are in the store', async () => {
    // Given
    const { result } = renderHook(() => useLoadV3Parameters(), { wrapper: v3Wrapper() });

    // When
    await act(async () => {
      await result.current([STANDARD_DEDUCTION_SINGLE]);
    });

    // Then
    expect(store.getState().metadata.parameters[STANDARD_DEDUCTION_SINGLE]?.values).toBeDefined();
  });

  test('given names already loaded then the load answers null, so the caller acts at once', async () => {
    const { result } = renderHook(() => useLoadV3Parameters(), { wrapper: v3Wrapper() });
    await act(async () => {
      await result.current([STANDARD_DEDUCTION_SINGLE]);
    });

    expect(result.current([STANDARD_DEDUCTION_SINGLE])).toBeNull();
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1);
  });
});

describe('useEnsureV3Parameters after the metadata reloads', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: answerCatalogParameters });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given the store was emptied by a new metadata load then the parameters are asked for again', async () => {
    // Given — one query client for the session, as the app has
    const queryClient = testQueryClient();
    const first = renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(queryClient),
    });
    await waitFor(() => expect(first.result.current.status).toBe('ready'));
    first.unmount();

    // When — another page loads v1's metadata, then v3's again
    store.dispatch(clearMetadata());
    await store.dispatch(
      fetchMetadataThunk(metadataRequest('us', 'v2', TEST_POLICYENGINE_VERSION))
    );
    const second = renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(queryClient),
    });

    // Then
    await waitFor(() => expect(second.result.current.status).toBe('ready'));
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(2);
    expect(store.getState().metadata.parameters[STANDARD_DEDUCTION_SINGLE]?.values).toBeDefined();
  });

  test('given the store was emptied then the load function asks again too', async () => {
    const queryClient = testQueryClient();
    const { result } = renderHook(() => useLoadV3Parameters(), { wrapper: v3Wrapper(queryClient) });
    await act(async () => {
      await result.current([STANDARD_DEDUCTION_SINGLE]);
    });

    store.dispatch(clearMetadata());
    await store.dispatch(
      fetchMetadataThunk(metadataRequest('us', 'v2', TEST_POLICYENGINE_VERSION))
    );
    await act(async () => {
      await result.current([STANDARD_DEDUCTION_SINGLE]);
    });

    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(2);
    expect(store.getState().metadata.v2ParameterIds?.[STANDARD_DEDUCTION_SINGLE]).toBe(
      STANDARD_DEDUCTION_SINGLE_ID
    );
  });
});

/** Every name the parameters route was asked for, in request order, repeats included. */
function requestedNames(fetchStub: ReturnType<typeof stubPublicApiFetch>): string[] {
  return requestsTo(fetchStub, PARAMETERS_PATH).flatMap((url) => url.searchParams.getAll('name'));
}

function unavailable() {
  return jsonResponse({ status: 'error', message: 'Unavailable' }, 503);
}

describe('v3 parameter loads that overlap on the v2 routes', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    stubPublicApiFetch({ [PARAMETERS_PATH]: answerCatalogParameters });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given names that arrive while earlier ones are loading then each name is requested once', async () => {
    // Given: the first request is answered only after more names arrive
    const firstRequest = holdFirstRequest({
      first: answerCatalogParameters,
      later: answerCatalogParameters,
    });
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: firstRequest.handler });
    const { result, rerender } = renderHook(
      ({ names }: { names: string[] }) => useEnsureV3Parameters(names),
      { initialProps: { names: [STANDARD_DEDUCTION_SINGLE] }, wrapper: v3Wrapper() }
    );
    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1));

    // When
    rerender({ names: [STANDARD_DEDUCTION_SINGLE, STANDARD_DEDUCTION_JOINT] });
    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(2));
    firstRequest.release();

    // Then
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(requestedNames(fetchStub).sort()).toEqual(
      [STANDARD_DEDUCTION_JOINT, STANDARD_DEDUCTION_SINGLE].sort()
    );
  });

  test('given a name a view is already requesting then the load asks only for the others and resolves once all are in', async () => {
    // Given
    const firstRequest = holdFirstRequest({
      first: answerCatalogParameters,
      later: answerCatalogParameters,
    });
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: firstRequest.handler });
    const queryClient = testQueryClient();
    renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(queryClient),
    });
    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1));
    const { result } = renderHook(() => useLoadV3Parameters(), {
      wrapper: v3Wrapper(queryClient),
    });

    // When
    let loadFinished = false;
    const load = result.current([STANDARD_DEDUCTION_SINGLE, STANDARD_DEDUCTION_JOINT])!.then(() => {
      loadFinished = true;
    });
    await waitFor(() =>
      expect(store.getState().metadata.parameters[STANDARD_DEDUCTION_JOINT]?.values).toBeDefined()
    );
    const finishedBeforeTheFirstAnswer = loadFinished;
    firstRequest.release();
    await act(() => load);

    // Then
    expect(finishedBeforeTheFirstAnswer).toBe(false);
    expect(requestedNames(fetchStub).sort()).toEqual(
      [STANDARD_DEDUCTION_JOINT, STANDARD_DEDUCTION_SINGLE].sort()
    );
    expect(store.getState().metadata.parameters[STANDARD_DEDUCTION_SINGLE]?.values).toBeDefined();
  });

  test('given a request another view started fails then a view waiting on it says so, and its retry loads the names', async () => {
    // Given
    const firstRequest = holdFirstRequest({ first: unavailable, later: answerCatalogParameters });
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: firstRequest.handler });
    const queryClient = testQueryClient();
    renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(queryClient),
    });
    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1));
    const { result } = renderHook(
      () => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE, STANDARD_DEDUCTION_JOINT]),
      { wrapper: v3Wrapper(queryClient) }
    );

    // When
    firstRequest.release();

    // Then
    await waitFor(() => expect(result.current.status).toBe('error'));
    act(() => {
      result.current.retry();
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });
});

describe('v3 parameter loads that finish after the model catalog reloads', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    stubPublicApiFetch({ [PARAMETERS_PATH]: answerCatalogParameters });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given the model catalog reloads while names load then the load fails rather than reporting them in', async () => {
    // Given
    const firstRequest = holdFirstRequest({
      first: answerCatalogParameters,
      later: answerCatalogParameters,
    });
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: firstRequest.handler });
    const { result } = renderHook(() => useLoadV3Parameters(), { wrapper: v3Wrapper() });
    const load = result.current([STANDARD_DEDUCTION_SINGLE])!;
    const outcome = load.then(
      () => 'resolved',
      (error: unknown) => (error instanceof Error ? error.message : String(error))
    );
    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1));

    // When: another load of the model catalog replaces the store's before the answer arrives
    await seedV2ModelCatalog();
    firstRequest.release();

    // Then
    expect(await outcome).toMatch(/reloaded/);
    expect(store.getState().metadata.parameters[STANDARD_DEDUCTION_SINGLE]).toBeUndefined();
  });
});

describe("v3 parameter requests that fail with a query client like the app's", () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    stubPublicApiFetch({ [PARAMETERS_PATH]: answerCatalogParameters });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a load's request fails once then it is retried, as a view's would be", async () => {
    // Given
    const firstRequest = holdFirstRequest({ first: unavailable, later: answerCatalogParameters });
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: firstRequest.handler });
    const { result } = renderHook(() => useLoadV3Parameters(), {
      wrapper: v3Wrapper(retryingTestQueryClient()),
    });

    // When
    const outcome = result.current([STANDARD_DEDUCTION_SINGLE])!.then(
      () => 'resolved',
      (error: unknown) => (error instanceof Error ? error.message : String(error))
    );
    firstRequest.release();

    // Then
    expect(await outcome).toBe('resolved');
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(2);
    expect(store.getState().metadata.parameters[STANDARD_DEDUCTION_SINGLE]?.values).toBeDefined();
  });

  test('given a request a view started has failed then a load asks for it again and resolves', async () => {
    // Given
    const firstRequest = holdFirstRequest({ first: unavailable, later: answerCatalogParameters });
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: firstRequest.handler });
    const queryClient = testQueryClient();
    const view = renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(queryClient),
    });
    firstRequest.release();
    await waitFor(() => expect(view.result.current.status).toBe('error'));
    const { result } = renderHook(() => useLoadV3Parameters(), {
      wrapper: v3Wrapper(queryClient),
    });

    // When
    await act(() => result.current([STANDARD_DEDUCTION_SINGLE])!);

    // Then
    expect(requestedNames(fetchStub)).toEqual([
      STANDARD_DEDUCTION_SINGLE,
      STANDARD_DEDUCTION_SINGLE,
    ]);
    await waitFor(() => expect(view.result.current.status).toBe('ready'));
  });
});

describe("v3 parameter loads that join requests views started, with a query client like the app's", () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    stubPublicApiFetch({ [PARAMETERS_PATH]: answerCatalogParameters });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a load joins a request whose only view then goes away then the request keeps retrying and the load resolves', async () => {
    // Given: a view's request that will fail once
    const firstRequest = holdFirstRequest({ first: unavailable, later: answerCatalogParameters });
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: firstRequest.handler });
    const queryClient = retryingTestQueryClient();
    const view = renderHook(() => useEnsureV3Parameters([STANDARD_DEDUCTION_SINGLE]), {
      wrapper: v3Wrapper(queryClient),
    });
    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1));
    const { result } = renderHook(() => useLoadV3Parameters(), {
      wrapper: v3Wrapper(queryClient),
    });
    const outcome = result.current([STANDARD_DEDUCTION_SINGLE])!.then(
      () => 'resolved',
      (error: unknown) => (error instanceof Error ? error.message : String(error))
    );

    // When: the view goes away (a picked parameter closes the browser), then its request fails
    view.unmount();
    firstRequest.release();

    // Then
    expect(await outcome).toBe('resolved');
    expect(requestedNames(fetchStub)).toEqual([
      STANDARD_DEDUCTION_SINGLE,
      STANDARD_DEDUCTION_SINGLE,
    ]);
  });

  test('given the model catalog reloads while a load is out then its request is not retried', async () => {
    // Given
    const firstRequest = holdFirstRequest({
      first: answerCatalogParameters,
      later: answerCatalogParameters,
    });
    fetchStub = stubPublicApiFetch({ [PARAMETERS_PATH]: firstRequest.handler });
    const { result } = renderHook(() => useLoadV3Parameters(), {
      wrapper: v3Wrapper(retryingTestQueryClient()),
    });
    const outcome = result.current([STANDARD_DEDUCTION_SINGLE])!.then(
      () => 'resolved',
      (error: unknown) => (error instanceof Error ? error.message : String(error))
    );
    await waitFor(() => expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1));

    // When
    await seedV2ModelCatalog();
    firstRequest.release();

    // Then
    expect(await outcome).toMatch(/reloaded/);
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(1);
  });
});

describe('v3 parameter loads once their requests settle', () => {
  beforeEach(async () => {
    stubPublicApiFetch({ [PARAMETERS_PATH]: answerCatalogParameters });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** How many observers follow the parameter requests in the query cache. */
  function parameterRequestObservers(queryClient: ReturnType<typeof testQueryClient>): number {
    return queryClient
      .getQueryCache()
      .findAll({ queryKey: ['v2-catalog-parameters'] })
      .reduce((count, query) => count + query.getObserversCount(), 0);
  }

  test('given a load succeeds then nothing follows its request any more', async () => {
    // Given
    const queryClient = testQueryClient();
    const { result } = renderHook(() => useLoadV3Parameters(), {
      wrapper: v3Wrapper(queryClient),
    });

    // When
    await act(() => result.current([STANDARD_DEDUCTION_SINGLE])!);

    // Then
    expect(parameterRequestObservers(queryClient)).toBe(0);
  });

  test('given a load fails then nothing follows its request any more', async () => {
    // Given
    stubPublicApiFetch({ [PARAMETERS_PATH]: unavailable });
    const queryClient = testQueryClient();
    const { result } = renderHook(() => useLoadV3Parameters(), {
      wrapper: v3Wrapper(queryClient),
    });

    // When
    await act(() => result.current([STANDARD_DEDUCTION_SINGLE])!.catch(() => undefined));

    // Then
    expect(parameterRequestObservers(queryClient)).toBe(0);
  });
});
