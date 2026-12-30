import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fetchLocalAreaBreakdown } from '@/api/societyWideCalculation';
import { UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS } from '@/constants/calculationDurations';
import {
  MAX_FAILED_POLLS,
  ukLocalAreaBreakdownQueryKey,
  useUKLocalAreaBreakdown,
} from '@/hooks/useUKLocalAreaBreakdown';
import {
  BREAKDOWN_POLL_INTERVAL_MS,
  COMPLETE_RESPONSE,
  FAILED_RESPONSE,
  LOADING_DATA_RESPONSE,
  NATIONAL_RESULT_FOR_BREAKDOWN_RESPONSE,
  NORMALIZED_BREAKDOWN,
  NOT_A_BREAKDOWN_MESSAGE,
  OTHER_BREAKDOWN_YEAR,
  POLL_FAILURE,
  QUEUED_RESPONSE,
  SCOTLAND_BREAKDOWN_REQUEST,
  TIME_LIMIT_MESSAGE,
  TIMED_LOADING_DATA_RESPONSE,
  UK_BREAKDOWN_REQUEST,
} from '@/tests/fixtures/hooks/useUKLocalAreaBreakdownMocks';
import {
  MEASURED_QUEUED_PROGRESS_AFTER_2_S,
  MEASURED_QUEUED_RESPONSE_FIELDS,
} from '@/tests/fixtures/libs/calculations/runProgressFixtures';
import {
  hideBrowserTab,
  restoreBrowserTabTracking,
} from '@/tests/fixtures/libs/queries/browserTabMocks';

vi.mock('@/api/societyWideCalculation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/societyWideCalculation')>()),
  fetchLocalAreaBreakdown: vi.fn(),
}));

const mockFetchLocalAreaBreakdown = vi.mocked(fetchLocalAreaBreakdown);

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function wrapperFor(queryClient: QueryClient) {
  return function QueryWrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe('useUKLocalAreaBreakdown', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    restoreBrowserTabTracking();
    vi.useRealTimers();
  });

  test('given the hook mounted then it sends no request before start', () => {
    // When
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });

    // Then
    expect(result.current.status).toBe('idle');
    expect(result.current.breakdown).toBeNull();
    expect(mockFetchLocalAreaBreakdown).not.toHaveBeenCalled();
  });

  test('given start then it polls until the run is ok and returns the areas', async () => {
    // Given
    mockFetchLocalAreaBreakdown
      .mockResolvedValueOnce(QUEUED_RESPONSE)
      .mockResolvedValueOnce(COMPLETE_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });

    // When
    act(() => result.current.start());

    // Then
    await waitFor(() => expect(result.current.queuePosition).toBe(3));
    expect(result.current.status).toBe('computing');
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS));
    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(result.current.breakdown).toEqual(NORMALIZED_BREAKDOWN);
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(2);
  });

  test('given the tab hidden while the run computes then it is still polled', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(QUEUED_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(1));
    hideBrowserTab();

    // When
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS * 2));

    // Then
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(3);
  });

  test('given a run that reports its stage then it exposes the stage and a progress inside it', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(TIMED_LOADING_DATA_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });

    // When
    act(() => result.current.start());

    // Then
    await waitFor(() => expect(result.current.stage).toBe('loading_data'));
    expect(result.current.progress).toBeGreaterThanOrEqual(LOADING_DATA_RESPONSE.progress!);
    expect(result.current.progress).toBeLessThanOrEqual(LOADING_DATA_RESPONSE.progress_max!);
  });

  test('given a run without the server’s time yet then it has no progress to show', async () => {
    // Given - answers with the stage but no server times
    mockFetchLocalAreaBreakdown.mockResolvedValue(LOADING_DATA_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });

    // When
    act(() => result.current.start());

    // Then
    await waitFor(() => expect(result.current.stage).toBe('loading_data'));
    expect(result.current.progress).toBeUndefined();
  });

  test('given the answer that submits the run arrives slowly then the first timed poll starts inside its stage', async () => {
    // Given - the submitting answer takes 20 s and has no server times
    mockFetchLocalAreaBreakdown
      .mockImplementationOnce(async () => {
        vi.setSystemTime(Date.now() + 20_000);
        return QUEUED_RESPONSE;
      })
      .mockResolvedValue({ ...QUEUED_RESPONSE, ...MEASURED_QUEUED_RESPONSE_FIELDS });
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(1));

    // When - the next poll has a measured queued stage, 2 s in
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS));

    // Then - not the browser clock's value for the 20 s before
    await waitFor(() => expect(result.current.progress).toBeDefined());
    expect(result.current.progress).toBeCloseTo(MEASURED_QUEUED_PROGRESS_AFTER_2_S, 1);
  });

  test('given the run fails then the status is error and retry sends the request again', async () => {
    // Given
    mockFetchLocalAreaBreakdown
      .mockResolvedValueOnce(FAILED_RESPONSE)
      .mockResolvedValueOnce(COMPLETE_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe(FAILED_RESPONSE.error);

    // When
    act(() => result.current.retry());

    // Then
    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(2);
  });

  test('given the request itself fails then the status is error', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockRejectedValue(new Error('Society-wide calculation failed'));
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });

    // When
    act(() => result.current.start());

    // Then
    await waitFor(() => expect(result.current.status).toBe('error'));
  });

  test('given a nation report then it asks for that nation and year with both policies', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(COMPLETE_RESPONSE);
    const queryClient = createQueryClient();
    const { result } = renderHook(() => useUKLocalAreaBreakdown(SCOTLAND_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(queryClient),
    });

    // When
    act(() => result.current.start());

    // Then
    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledWith(
      SCOTLAND_BREAKDOWN_REQUEST.countryId,
      SCOTLAND_BREAKDOWN_REQUEST.reformPolicyId,
      SCOTLAND_BREAKDOWN_REQUEST.baselinePolicyId,
      { region: SCOTLAND_BREAKDOWN_REQUEST.region, time_period: SCOTLAND_BREAKDOWN_REQUEST.year }
    );
    expect(
      queryClient.getQueryData([
        'uk-local-area-breakdown',
        SCOTLAND_BREAKDOWN_REQUEST.countryId,
        SCOTLAND_BREAKDOWN_REQUEST.reformPolicyId,
        SCOTLAND_BREAKDOWN_REQUEST.baselinePolicyId,
        SCOTLAND_BREAKDOWN_REQUEST.region,
        SCOTLAND_BREAKDOWN_REQUEST.year,
      ])
    ).toBeDefined();
  });

  test('given a report with no region then the key and the request read the UK', () => {
    // When
    const queryKey = ukLocalAreaBreakdownQueryKey({ ...UK_BREAKDOWN_REQUEST, region: undefined });

    // Then
    expect(queryKey).toEqual(ukLocalAreaBreakdownQueryKey(UK_BREAKDOWN_REQUEST));
  });

  test.each([
    ['country', { countryId: 'us' }],
    ['reform', { reformPolicyId: '2' }],
    ['baseline', { baselinePolicyId: '7' }],
    ['region', { region: 'country/wales' }],
    ['year', { year: '2027' }],
  ])('given a different %s then the key differs', (_field, change) => {
    // When
    const queryKey = ukLocalAreaBreakdownQueryKey({ ...UK_BREAKDOWN_REQUEST, ...change });

    // Then
    expect(queryKey).not.toEqual(ukLocalAreaBreakdownQueryKey(UK_BREAKDOWN_REQUEST));
  });

  test('given a result already fetched then a new view gets it without start', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(COMPLETE_RESPONSE);
    const queryClient = createQueryClient();
    const first = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(queryClient),
    });
    act(() => first.result.current.start());
    await waitFor(() => expect(first.result.current.status).toBe('complete'));
    first.unmount();

    // When
    const second = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(queryClient),
    });

    // Then
    expect(second.result.current.status).toBe('complete');
    expect(second.result.current.breakdown).toEqual(NORMALIZED_BREAKDOWN);
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(1);
  });

  test('given two views of the same report then one start sends one request for both', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(COMPLETE_RESPONSE);
    const { result } = renderHook(
      () => ({
        constituencies: useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST),
        localAuthorities: useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST),
      }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // When
    act(() => result.current.constituencies.start());

    // Then
    await waitFor(() => expect(result.current.localAuthorities.status).toBe('complete'));
    expect(result.current.localAuthorities.breakdown).toEqual(NORMALIZED_BREAKDOWN);
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(1);
  });

  test('given a view opened while another view runs the breakdown then it follows the run', async () => {
    // Given
    mockFetchLocalAreaBreakdown
      .mockResolvedValueOnce(QUEUED_RESPONSE)
      .mockResolvedValueOnce(COMPLETE_RESPONSE);
    const queryClient = createQueryClient();
    const first = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(queryClient),
    });
    act(() => first.result.current.start());
    await waitFor(() => expect(first.result.current.status).toBe('computing'));
    first.unmount();

    // When
    const second = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(queryClient),
    });
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS));

    // Then
    await waitFor(() => expect(second.result.current.status).toBe('complete'));
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(2);
  });

  test('given the report policies are not known yet then start sends nothing', () => {
    // Given
    const { result } = renderHook(
      () => useUKLocalAreaBreakdown({ ...UK_BREAKDOWN_REQUEST, reformPolicyId: undefined }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // When
    act(() => result.current.start());

    // Then
    expect(result.current.canStart).toBe(false);
    expect(result.current.status).toBe('idle');
    expect(mockFetchLocalAreaBreakdown).not.toHaveBeenCalled();
  });

  test('given start for one year then a switch to another year sends nothing until its own start', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(COMPLETE_RESPONSE);
    const { result, rerender } = renderHook(({ request }) => useUKLocalAreaBreakdown(request), {
      initialProps: { request: UK_BREAKDOWN_REQUEST },
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.status).toBe('complete'));

    // When
    rerender({ request: { ...UK_BREAKDOWN_REQUEST, year: OTHER_BREAKDOWN_YEAR } });
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS));

    // Then
    expect(result.current.status).toBe('idle');
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(1);
  });

  test('given a switch back to a year already computed then its result shows without start', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(COMPLETE_RESPONSE);
    const { result, rerender } = renderHook(({ request }) => useUKLocalAreaBreakdown(request), {
      initialProps: { request: UK_BREAKDOWN_REQUEST },
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.status).toBe('complete'));
    rerender({ request: { ...UK_BREAKDOWN_REQUEST, year: OTHER_BREAKDOWN_YEAR } });

    // When
    rerender({ request: UK_BREAKDOWN_REQUEST });

    // Then
    expect(result.current.status).toBe('complete');
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(1);
  });

  test('given an ok response that is not a breakdown then the status is error with a clear message', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(NATIONAL_RESULT_FOR_BREAKDOWN_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });

    // When
    act(() => result.current.start());

    // Then
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe(NOT_A_BREAKDOWN_MESSAGE);
    expect(result.current.breakdown).toBeNull();
  });

  test('given the run fails while polling then polling stops', async () => {
    // Given
    mockFetchLocalAreaBreakdown
      .mockResolvedValueOnce(QUEUED_RESPONSE)
      .mockResolvedValueOnce(FAILED_RESPONSE)
      .mockResolvedValue(QUEUED_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.status).toBe('computing'));
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS));
    await waitFor(() => expect(result.current.status).toBe('error'));

    // When
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS * 3));

    // Then
    expect(result.current.status).toBe('error');
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(2);
  });

  test('given a computing run whose polls fail a few times in a row then it keeps polling and completes', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValueOnce(QUEUED_RESPONSE);
    for (let index = 0; index < MAX_FAILED_POLLS; index++) {
      mockFetchLocalAreaBreakdown.mockRejectedValueOnce(POLL_FAILURE);
    }
    mockFetchLocalAreaBreakdown.mockResolvedValueOnce(COMPLETE_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.status).toBe('computing'));

    // When
    for (let poll = 0; poll < MAX_FAILED_POLLS; poll++) {
      await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS));
      expect(result.current.status).toBe('computing');
    }
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS));

    // Then
    await waitFor(() => expect(result.current.status).toBe('complete'));
    expect(result.current.breakdown).toEqual(NORMALIZED_BREAKDOWN);
  });

  test('given a computing run whose polls keep failing then it fails after one more failure than it outlasts', async () => {
    // Given
    mockFetchLocalAreaBreakdown
      .mockResolvedValueOnce(QUEUED_RESPONSE)
      .mockRejectedValue(POLL_FAILURE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.status).toBe('computing'));

    // When
    await act(() =>
      vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS * (MAX_FAILED_POLLS + 1))
    );

    // Then
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe(POLL_FAILURE.message);
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(MAX_FAILED_POLLS + 2);
  });

  test('given a run that computes past the time limit then it fails with retry, and retry checks the run again', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(QUEUED_RESPONSE);
    const { result } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.status).toBe('computing'));

    // When
    vi.setSystemTime(Date.now() + UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS);
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS));

    // Then
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe(TIME_LIMIT_MESSAGE);

    // When
    mockFetchLocalAreaBreakdown.mockResolvedValue(COMPLETE_RESPONSE);
    act(() => result.current.retry());

    // Then
    await waitFor(() => expect(result.current.status).toBe('complete'));
  });

  test('given the view unmounted while the run computes then polling stops', async () => {
    // Given
    mockFetchLocalAreaBreakdown.mockResolvedValue(QUEUED_RESPONSE);
    const { result, unmount } = renderHook(() => useUKLocalAreaBreakdown(UK_BREAKDOWN_REQUEST), {
      wrapper: wrapperFor(createQueryClient()),
    });
    act(() => result.current.start());
    await waitFor(() => expect(result.current.status).toBe('computing'));

    // When
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(BREAKDOWN_POLL_INTERVAL_MS * 3));

    // Then
    expect(mockFetchLocalAreaBreakdown).toHaveBeenCalledTimes(1);
  });
});
