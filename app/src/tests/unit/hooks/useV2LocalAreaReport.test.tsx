import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  findV2ReportsByDatasetIndependentKey,
  submitV2LocalAreaReport,
} from '@/api/v2LocalAreaReports';
import { listV2ReportRuns, rerunV2Report } from '@/api/v2ReportRuns';
import { fetchV2Report } from '@/api/v2Reports';
import { V2ApiError } from '@/api/v2UserClient';
import { UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS } from '@/constants/calculationDurations';
import { useV2LocalAreaReport } from '@/hooks/useV2LocalAreaReport';
import {
  NO_LOCAL_AREA_DATASET_MESSAGE,
  UK_CURRENT_VERSIONS,
  UK_LOCAL_AREA_REPORT_ID,
  UK_LOCAL_AREA_RUN_ID,
  ukLocalAreaReport,
  ukNationalReport,
  WITHHELD_CONSTITUENCY_CODES,
} from '@/tests/fixtures/api/publicApi/v2LocalAreaReportMocks';
import {
  calculatingLocalAreaReport,
  failedLocalAreaReport,
  failedOlderLocalAreaReport,
  LOCAL_AREA_FAILURE_MESSAGE,
  LOCAL_AREA_POLL_INTERVAL_MS,
  LOCAL_AREA_TIME_LIMIT_MESSAGE,
  localAreaReportCalculatingOn,
  localAreaRunOn,
  NEW_LOCAL_AREA_RUN_ID,
  olderNationalReport,
  runListOf,
  SEARCH_FAILURE_MESSAGE,
  UK_NEWER_VERSIONS,
  UK_OLDER_VERSIONS,
} from '@/tests/fixtures/hooks/useV2LocalAreaReportMocks';

vi.mock('@/api/v2LocalAreaReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2LocalAreaReports')>()),
  findV2ReportsByDatasetIndependentKey: vi.fn(),
  submitV2LocalAreaReport: vi.fn(),
}));

vi.mock('@/api/v2ReportRuns', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2ReportRuns')>()),
  listV2ReportRuns: vi.fn(),
  rerunV2Report: vi.fn(),
}));

vi.mock('@/api/v2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Reports')>()),
  fetchV2Report: vi.fn(),
}));

const mockFind = vi.mocked(findV2ReportsByDatasetIndependentKey);
const mockSubmit = vi.mocked(submitV2LocalAreaReport);
const mockListRuns = vi.mocked(listV2ReportRuns);
const mockRerun = vi.mocked(rerunV2Report);
const mockFetchReport = vi.mocked(fetchV2Report);

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function wrapperFor(queryClient: QueryClient) {
  return function QueryWrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

/** The search finds the national report and the given local-area reports. */
function searchFinds(...localAreaReports: ReturnType<typeof ukLocalAreaReport>[]) {
  mockFind.mockResolvedValue([...localAreaReports, ukNationalReport()]);
}

describe('useV2LocalAreaReport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('given the tab is not open then nothing is searched or created', () => {
    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: false }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    expect(result.current.breakdown.status).toBe('idle');
    expect(mockFind).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  test('given a local-area run that succeeded on the national run’s versions then its areas are the breakdown', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [localAreaRunOn(UK_CURRENT_VERSIONS)])
    );
    mockFetchReport.mockResolvedValue(ukLocalAreaReport());

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('complete'));
    expect(result.current.breakdown.breakdown?.constituency_withheld_codes).toEqual(
      WITHHELD_CONSTITUENCY_CODES
    );
    expect(mockFetchReport).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID, {
      runId: UK_LOCAL_AREA_RUN_ID,
    });
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  test('given no local-area report then one is created with the national report’s comparison and followed', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport());
    mockFetchReport
      .mockResolvedValueOnce(calculatingLocalAreaReport())
      .mockResolvedValue(ukLocalAreaReport());

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('computing'));
    expect(mockSubmit).toHaveBeenCalledWith(ukNationalReport());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOCAL_AREA_POLL_INTERVAL_MS);
    });
    await waitFor(() => expect(result.current.breakdown.status).toBe('complete'));
  });

  test('given only older local-area runs and a national run on the current versions then the local-area report is created on them', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [localAreaRunOn(UK_OLDER_VERSIONS)])
    );
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));

    // When
    renderHook(() => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }), {
      wrapper: wrapperFor(createQueryClient()),
    });

    // Then
    await waitFor(() =>
      expect(mockFetchReport).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID, {
        runId: NEW_LOCAL_AREA_RUN_ID,
      })
    );
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  test('given a national report without a key then the local-area report is created without a search', async () => {
    // Given
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport());
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport());
    const national = ukNationalReport({ dataset_independent_key: null });

    // When
    renderHook(() => useV2LocalAreaReport({ national, enabled: true }), {
      wrapper: wrapperFor(createQueryClient()),
    });

    // Then
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith(national));
    expect(mockFind).not.toHaveBeenCalled();
  });

  test('given a national run on older versions and no local-area run on them then nothing is created', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [localAreaRunOn(UK_CURRENT_VERSIONS)])
    );

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: olderNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));
    expect(result.current.blocked).toMatchObject({ rerun: null });
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(mockFetchReport).not.toHaveBeenCalled();
  });

  test('given a national run on older versions with a local-area run on them then that run is shown', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [
        localAreaRunOn(UK_CURRENT_VERSIONS, NEW_LOCAL_AREA_RUN_ID),
        localAreaRunOn(UK_OLDER_VERSIONS),
      ])
    );
    mockFetchReport.mockResolvedValue(ukLocalAreaReport());

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: olderNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('complete'));
    expect(mockFetchReport).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID, {
      runId: UK_LOCAL_AREA_RUN_ID,
    });
  });

  test('given the older-versions notice and the page’s re-run then the national report and then its local-area report run again', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    const calls: string[] = [];
    const rerunNationalReport = vi.fn(async () => {
      calls.push('national');
    });
    mockSubmit.mockImplementation(async () => {
      calls.push('local areas');
      return calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID);
    });
    const national = olderNationalReport();
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national, enabled: true, rerunNationalReport }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));

    // When
    await act(async () => {
      const blocked = result.current.blocked;
      if (blocked?.reason === 'older_versions') {
        blocked.rerun?.();
      }
    });

    // Then
    await waitFor(() => expect(calls).toEqual(['national', 'local areas']));
    expect(mockSubmit).toHaveBeenCalledWith(national);
    expect(result.current.blocked).toBeNull();
    expect(result.current.breakdown.status).toBe('computing');
  });

  test('given API v1 refuses the data source on this release then the local areas are unavailable', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockRejectedValue(new V2ApiError(422, NO_LOCAL_AREA_DATASET_MESSAGE));

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(result.current.blocked?.reason).toBe('no_local_area_dataset'));
  });

  test('given the local-area run failed then Retry runs the local-area report again and follows its new run', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [failedLocalAreaReport().run!])
    );
    mockFetchReport.mockImplementation(async (_country, _report, options) =>
      options?.runId === NEW_LOCAL_AREA_RUN_ID
        ? calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID)
        : failedLocalAreaReport()
    );
    mockRerun.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));
    expect(result.current.breakdown.error).toBe(LOCAL_AREA_FAILURE_MESSAGE);

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then
    await waitFor(() =>
      expect(mockFetchReport).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID, {
        runId: NEW_LOCAL_AREA_RUN_ID,
      })
    );
    expect(mockRerun).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID);
    expect(result.current.breakdown.status).toBe('computing');
  });

  test('given the local-area run calculates past the time limit then it fails with Retry', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [calculatingLocalAreaReport().run!])
    );
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport());
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('computing'));

    // When
    await act(async () => {
      await vi.advanceTimersByTimeAsync(
        UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS + LOCAL_AREA_POLL_INTERVAL_MS
      );
    });

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));
    expect(result.current.breakdown.error).toBe(LOCAL_AREA_TIME_LIMIT_MESSAGE);
  });

  test('given the search fails then its error shows, and Retry searches again', async () => {
    // Given
    mockFind.mockRejectedValueOnce(new V2ApiError(0, SEARCH_FAILURE_MESSAGE));
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));
    expect(result.current.breakdown.error).toBe(SEARCH_FAILURE_MESSAGE);
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [localAreaRunOn(UK_CURRENT_VERSIONS)])
    );
    mockFetchReport.mockResolvedValue(ukLocalAreaReport());

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('complete'));
    expect(mockFind).toHaveBeenCalledTimes(2);
  });

  test('given two views of one report then they share one search and one create', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport());
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport());
    const wrapper = wrapperFor(createQueryClient());

    // When
    const { result } = renderHook(
      () => [
        useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
        useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      ],
      { wrapper }
    );

    // Then
    await waitFor(() =>
      expect(result.current.map((view) => view.breakdown.status)).toEqual([
        'computing',
        'computing',
      ])
    );
    expect(mockFind).toHaveBeenCalledTimes(1);
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  test('given the page left and came back after the time limit then the run is read again and fails with Retry', async () => {
    // Given: the run is followed, then the page is left while it calculates.
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [calculatingLocalAreaReport().run!])
    );
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport());
    const queryClient = createQueryClient();
    const firstView = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(queryClient) }
    );
    await waitFor(() => expect(firstView.result.current.breakdown.status).toBe('computing'));
    firstView.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS + 1000);
    });
    const readsBeforeReturning = mockFetchReport.mock.calls.length;

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(queryClient) }
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOCAL_AREA_POLL_INTERVAL_MS);
    });

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));
    expect(result.current.breakdown.error).toBe(LOCAL_AREA_TIME_LIMIT_MESSAGE);
    expect(mockFetchReport.mock.calls.length).toBeGreaterThan(readsBeforeReturning);
  });

  test('given the time limit passed then Retry reads the run again and follows it', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [calculatingLocalAreaReport().run!])
    );
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport());
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('computing'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(
        UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS + LOCAL_AREA_POLL_INTERVAL_MS
      );
    });
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));
    mockFetchReport.mockResolvedValue(ukLocalAreaReport());

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('complete'));
  });

  test('given the create answers a run on newer versions than the national run then the tab offers the older-versions notice', async () => {
    // Given: API v1 moved to a newer release after the page read the national report.
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockResolvedValue(localAreaReportCalculatingOn(UK_NEWER_VERSIONS));

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));
    expect(mockFetchReport).not.toHaveBeenCalled();
  });

  test('given the re-run of both is refused the local-area data source on this release then the local areas are unavailable', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockRejectedValue(new V2ApiError(422, NO_LOCAL_AREA_DATASET_MESSAGE));
    const rerunNationalReport = vi.fn(async () => undefined);
    const { result } = renderHook(
      () =>
        useV2LocalAreaReport({
          national: olderNationalReport(),
          enabled: true,
          rerunNationalReport,
        }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));

    // When
    await act(async () => {
      const blocked = result.current.blocked;
      if (blocked?.reason === 'older_versions') {
        blocked.rerun?.();
      }
    });

    // Then
    await waitFor(() => expect(result.current.blocked?.reason).toBe('no_local_area_dataset'));
  });

  test('given a failed local-area run beside a national run on older versions then Retry offers to re-run both', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [failedOlderLocalAreaReport().run!])
    );
    mockFetchReport.mockResolvedValue(failedOlderLocalAreaReport());
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: olderNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));
    expect(mockRerun).not.toHaveBeenCalled();
  });
});
