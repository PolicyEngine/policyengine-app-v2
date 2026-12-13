import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  findV2ReportsByDatasetIndependentKey,
  submitV2LocalAreaReport,
} from '@/api/v2LocalAreaReports';
import { listV2ReportRuns, RerunNamedRunError, rerunV2Report } from '@/api/v2ReportRuns';
import { fetchV2Report } from '@/api/v2Reports';
import { V2ApiError } from '@/api/v2UserClient';
import { UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS } from '@/constants/calculationDurations';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import { useV2LocalAreaReport, type V2LocalAreaReportInput } from '@/hooks/useV2LocalAreaReport';
import {
  NO_LOCAL_AREA_DATASET_MESSAGE,
  UK_BUDGET_WINDOW_REPORT_ID,
  UK_CURRENT_VERSIONS,
  UK_DATASET_INDEPENDENT_KEY,
  UK_LOCAL_AREA_REPORT_ID,
  UK_LOCAL_AREA_RUN_ID,
  ukLocalAreaReport,
  ukNationalReport,
  WITHHELD_CONSTITUENCY_CODES,
} from '@/tests/fixtures/api/publicApi/v2LocalAreaReportMocks';
import { v2BudgetWindowReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  calculatingLocalAreaReport,
  EARLIER_PAGE_RERUN_FAILURE,
  failedLocalAreaReport,
  failedOlderLocalAreaReport,
  LOCAL_AREA_FAILURE_MESSAGE,
  LOCAL_AREA_POLL_INTERVAL_MS,
  LOCAL_AREA_TIME_LIMIT_MESSAGE,
  localAreaReportCalculatingOn,
  localAreaRunOn,
  NAMED_RUN_READ_FAILURE_MESSAGE,
  NEW_LOCAL_AREA_RUN_ID,
  olderNationalReport,
  PAGE_RERUN_FAILURE_MESSAGE,
  PAGE_RERUN_REFUSAL_MESSAGE,
  pageRerun,
  readerPageRerun,
  RUN_UNDER_WAY_MESSAGE,
  runListOf,
  runningPageRerunState,
  SEARCH_FAILURE_MESSAGE,
  UK_NEWER_VERSIONS,
  UK_OLDER_VERSIONS,
} from '@/tests/fixtures/hooks/useV2LocalAreaReportMocks';
import { READER_CLIENT } from '@/tests/fixtures/hooks/v2ReportClientMocks';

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

vi.mock('@/hooks/useV2Reports', async (importOriginal) => {
  const { READER_CLIENT } = await import('@/tests/fixtures/hooks/v2ReportClientMocks');
  return {
    ...(await importOriginal<typeof import('@/hooks/useV2Reports')>()),
    useV2ReportClient: () => READER_CLIENT,
  };
});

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

/** Presses the older-versions notice's button, which re-runs the page and then the local areas. */
async function clickRerunBoth(result: { current: ReturnType<typeof useV2LocalAreaReport> }) {
  await act(async () => {
    const blocked = result.current.blocked;
    if (blocked?.reason === 'older_versions') {
      blocked.rerun?.();
    }
  });
}

/** The search finds the local-area report, whose run succeeded on the national run's versions. */
function localAreaRunFound() {
  searchFinds(ukLocalAreaReport());
  mockListRuns.mockResolvedValue(
    runListOf(UK_LOCAL_AREA_REPORT_ID, [localAreaRunOn(UK_CURRENT_VERSIONS)])
  );
  mockFetchReport.mockResolvedValue(ukLocalAreaReport());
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
      client: READER_CLIENT,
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
    expect(mockSubmit).toHaveBeenCalledWith(ukNationalReport(), READER_CLIENT);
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
        client: READER_CLIENT,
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
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith(national, READER_CLIENT));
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

  test('given a reader who may not re-run the page’s report and a national run on older versions then the older-versions notice offers no re-run', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [localAreaRunOn(UK_CURRENT_VERSIONS)])
    );
    const nationalRerun = readerPageRerun();

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: olderNationalReport(), enabled: true, nationalRerun }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));
    expect(result.current.blocked).toMatchObject({ rerun: null });
    expect(nationalRerun.rerun).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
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
      client: READER_CLIENT,
    });
  });

  test('given the older-versions notice and the page’s re-run then the national report and then its local-area report run again', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    const calls: string[] = [];
    const nationalRerun = pageRerun(async () => {
      calls.push('national');
    });
    mockSubmit.mockImplementation(async () => {
      calls.push('local areas');
      return calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID);
    });
    const national = olderNationalReport();
    const { result, rerender } = renderHook(
      (input: V2LocalAreaReportInput) => useV2LocalAreaReport(input),
      {
        initialProps: { national, enabled: true, nationalRerun },
        wrapper: wrapperFor(createQueryClient()),
      }
    );
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));

    // When
    await clickRerunBoth(result);
    rerender({
      national,
      enabled: true,
      nationalRerun: { ...nationalRerun, state: runningPageRerunState() },
    });

    // Then
    await waitFor(() => expect(calls).toEqual(['national', 'local areas']));
    expect(nationalRerun.rerun).toHaveBeenCalledWith({ force: false });
    expect(mockSubmit).toHaveBeenCalledWith(national, READER_CLIENT);
    expect(result.current.blocked).toBeNull();
    expect(result.current.breakdown.status).toBe('computing');
  });

  test('given API v2 refuses the data source on this release then the local areas are unavailable', async () => {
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
        client: READER_CLIENT,
      })
    );
    expect(mockRerun).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID, {}, READER_CLIENT);
    expect(result.current.breakdown.status).toBe('computing');
  });

  test('given the local-area run calculates past the time limit then it shows the time limit’s error', async () => {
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

  test('given the page left and came back after the time limit then the run is read again and shows the time limit’s error', async () => {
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
    // Given: API v2 moved to a newer release after the page read the national report.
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
    const { result } = renderHook(
      () =>
        useV2LocalAreaReport({
          national: olderNationalReport(),
          enabled: true,
          nationalRerun: pageRerun(),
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

  test('given a failed local-area run beside a national run on older versions then Retry shows the older-versions notice with its re-run', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [failedOlderLocalAreaReport().run!])
    );
    mockFetchReport.mockResolvedValue(failedOlderLocalAreaReport());
    const { result } = renderHook(
      () =>
        useV2LocalAreaReport({
          national: olderNationalReport(),
          enabled: true,
          nationalRerun: pageRerun(),
        }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then
    await waitFor(() =>
      expect(result.current.blocked).toMatchObject({
        reason: 'older_versions',
        rerun: expect.any(Function),
      })
    );
    expect(mockRerun).not.toHaveBeenCalled();
  });

  test('given the tab opens then the search and the run list go as the reader', async () => {
    // Given
    localAreaRunFound();

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('complete'));
    expect(mockFind).toHaveBeenCalledWith('uk', UK_DATASET_INDEPENDENT_KEY, READER_CLIENT);
    expect(mockListRuns).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID, READER_CLIENT);
  });

  test('given the tab hidden after its maps showed then the hook keeps them and reads nothing more', async () => {
    // Given
    localAreaRunFound();
    const { result, rerender } = renderHook(
      (input: V2LocalAreaReportInput) => useV2LocalAreaReport(input),
      {
        initialProps: { national: ukNationalReport(), enabled: true },
        wrapper: wrapperFor(createQueryClient()),
      }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('complete'));
    const readsWhileOpen = mockFetchReport.mock.calls.length;

    // When
    rerender({ national: ukNationalReport(), enabled: false });

    // Then
    expect(result.current.breakdown.status).toBe('complete');
    expect(result.current.breakdown.breakdown).not.toBeNull();
    expect(mockFetchReport.mock.calls.length).toBe(readsWhileOpen);
  });

  test('given the tab hidden while its run calculates then polling stops until the tab opens again', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [calculatingLocalAreaReport().run!])
    );
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport());
    const { result, rerender } = renderHook(
      (input: V2LocalAreaReportInput) => useV2LocalAreaReport(input),
      {
        initialProps: { national: ukNationalReport(), enabled: true },
        wrapper: wrapperFor(createQueryClient()),
      }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('computing'));

    // When
    rerender({ national: ukNationalReport(), enabled: false });
    const readsWhenHidden = mockFetchReport.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOCAL_AREA_POLL_INTERVAL_MS * 3);
    });

    // Then
    expect(mockFetchReport.mock.calls.length).toBe(readsWhenHidden);
    expect(result.current.breakdown.status).toBe('computing');
    rerender({ national: ukNationalReport(), enabled: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOCAL_AREA_POLL_INTERVAL_MS);
    });
    expect(mockFetchReport.mock.calls.length).toBeGreaterThan(readsWhenHidden);
  });

  test('given the page’s re-run fails after it started then the tab shows its error, and Retry re-runs the page again', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    const national = olderNationalReport();
    const startedRerun = pageRerun();
    const { result, rerender } = renderHook(
      (input: V2LocalAreaReportInput) => useV2LocalAreaReport(input),
      {
        initialProps: { national, enabled: true, nationalRerun: startedRerun },
        wrapper: wrapperFor(createQueryClient()),
      }
    );
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));
    await act(async () => {
      const blocked = result.current.blocked;
      if (blocked?.reason === 'older_versions') {
        blocked.rerun?.();
      }
    });
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));

    // When
    const failedRerun: ReportRerun = {
      ...startedRerun,
      state: { status: 'failed', force: false, message: PAGE_RERUN_FAILURE_MESSAGE },
    };
    rerender({ national, enabled: true, nationalRerun: failedRerun });

    // Then
    expect(result.current.breakdown.status).toBe('error');
    expect(result.current.breakdown.error).toBe(PAGE_RERUN_FAILURE_MESSAGE);
    await act(async () => {
      result.current.breakdown.retry();
    });
    await waitFor(() => expect(startedRerun.rerun).toHaveBeenCalledTimes(2));
  });

  test('given the page visited again after its re-run stopped then the older-versions notice shows again', async () => {
    // Given: the re-run of both was asked for on an earlier visit.
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    const national = olderNationalReport();
    const queryClient = createQueryClient();
    const nationalRerun = pageRerun();
    const firstVisit = renderHook((input: V2LocalAreaReportInput) => useV2LocalAreaReport(input), {
      initialProps: { national, enabled: true, nationalRerun },
      wrapper: wrapperFor(queryClient),
    });
    await waitFor(() => expect(firstVisit.result.current.blocked?.reason).toBe('older_versions'));
    await clickRerunBoth(firstVisit.result);
    firstVisit.rerender({
      national,
      enabled: true,
      nationalRerun: { ...nationalRerun, state: runningPageRerunState() },
    });
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
    firstVisit.unmount();

    // When: the page opens again on the same older run, with no re-run under way.
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national, enabled: true, nationalRerun: pageRerun() }),
      { wrapper: wrapperFor(queryClient) }
    );

    // Then
    await waitFor(() =>
      expect(result.current.blocked).toMatchObject({
        reason: 'older_versions',
        rerun: expect.any(Function),
      })
    );
  });

  test('given the page’s re-run still calculates then the tab’s bar moves with the clock', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    const national = olderNationalReport();
    const nationalRerun = pageRerun();
    const { result, rerender } = renderHook(
      (input: V2LocalAreaReportInput) => useV2LocalAreaReport(input),
      {
        initialProps: { national, enabled: true, nationalRerun },
        wrapper: wrapperFor(createQueryClient()),
      }
    );
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));
    await clickRerunBoth(result);
    rerender({
      national,
      enabled: true,
      nationalRerun: { ...nationalRerun, state: runningPageRerunState() },
    });
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
    const progressBefore = result.current.breakdown.progress ?? 0;

    // When
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    // Then
    expect(result.current.breakdown.status).toBe('computing');
    expect(result.current.breakdown.progress ?? 0).toBeGreaterThan(progressBefore);
  });

  test('given the page’s re-run calculates past the time limit then the tab shows the time limit’s error, and Retry asks again', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    const national = olderNationalReport();
    const nationalRerun = pageRerun();
    const { result, rerender } = renderHook(
      (input: V2LocalAreaReportInput) => useV2LocalAreaReport(input),
      {
        initialProps: { national, enabled: true, nationalRerun },
        wrapper: wrapperFor(createQueryClient()),
      }
    );
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));
    await clickRerunBoth(result);
    rerender({
      national,
      enabled: true,
      nationalRerun: { ...nationalRerun, state: runningPageRerunState() },
    });
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));

    // When
    await act(async () => {
      await vi.advanceTimersByTimeAsync(
        UK_LOCAL_AREA_BREAKDOWN_TIME_LIMIT_MS + LOCAL_AREA_POLL_INTERVAL_MS
      );
    });

    // Then
    expect(result.current.breakdown.status).toBe('error');
    expect(result.current.breakdown.error).toBe(LOCAL_AREA_TIME_LIMIT_MESSAGE);
    await act(async () => {
      result.current.breakdown.retry();
    });
    await waitFor(() => expect(nationalRerun.rerun).toHaveBeenCalledTimes(2));
  });

  test('given an earlier page re-run failed then asking again shows the new re-run’s progress, not the old failure', async () => {
    // Given: the page's last re-run failed, and the new one has not answered yet.
    mockFind.mockResolvedValue([ukNationalReport()]);
    const national = olderNationalReport();
    const nationalRerun = pageRerun(() => new Promise<void>(() => {}), EARLIER_PAGE_RERUN_FAILURE);
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national, enabled: true, nationalRerun }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));

    // When
    await clickRerunBoth(result);

    // Then
    await waitFor(() => expect(result.current.breakdown.status).toBe('computing'));
    expect(result.current.breakdown.error).toBeUndefined();
  });

  test('given API v2 refuses the page’s re-run then the tab shows its message, and Retry asks again', async () => {
    // Given
    mockFind.mockResolvedValue([ukNationalReport()]);
    const national = olderNationalReport();
    const nationalRerun = pageRerun(async () => {
      throw new V2ApiError(409, PAGE_RERUN_REFUSAL_MESSAGE);
    });
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national, enabled: true, nationalRerun }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));

    // When
    await clickRerunBoth(result);

    // Then
    await waitFor(() => expect(result.current.breakdown.error).toBe(PAGE_RERUN_REFUSAL_MESSAGE));
    expect(mockSubmit).not.toHaveBeenCalled();
    await act(async () => {
      result.current.breakdown.retry();
    });
    await waitFor(() => expect(nationalRerun.rerun).toHaveBeenCalledTimes(2));
  });

  test('given API v2 answers a local-area run of another kind then Retry reads it again', async () => {
    // Given
    localAreaRunFound();
    mockFetchReport.mockResolvedValue(v2BudgetWindowReport());
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));
    const readsBeforeRetry = mockFetchReport.mock.calls.length;

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then
    await waitFor(() =>
      expect(mockFetchReport.mock.calls.length).toBeGreaterThan(readsBeforeRetry)
    );
  });

  test('given the re-run is answered with the run it named then Retry follows that run to its maps', async () => {
    // Given: API v2 answers the local-area report's re-run 409, naming a run that has succeeded.
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [failedLocalAreaReport().run!])
    );
    mockFetchReport.mockImplementation(async (_country, _report, options) =>
      options?.runId === NEW_LOCAL_AREA_RUN_ID
        ? ukLocalAreaReport({ run: localAreaRunOn(UK_CURRENT_VERSIONS, NEW_LOCAL_AREA_RUN_ID) })
        : failedLocalAreaReport()
    );
    mockRerun.mockRejectedValue(
      new RerunNamedRunError(409, RUN_UNDER_WAY_MESSAGE, NEW_LOCAL_AREA_RUN_ID)
    );
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then: only a followed run's read gives the maps.
    await waitFor(() => expect(result.current.breakdown.status).toBe('complete'));
    expect(mockFetchReport).toHaveBeenCalledWith('uk', UK_LOCAL_AREA_REPORT_ID, {
      runId: NEW_LOCAL_AREA_RUN_ID,
      client: READER_CLIENT,
    });
  });

  test('given the run a refused re-run names cannot be read then the tab shows the error, and Retry asks again', async () => {
    // Given
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [failedLocalAreaReport().run!])
    );
    mockFetchReport.mockImplementation(async (_country, _report, options) => {
      if (options?.runId === NEW_LOCAL_AREA_RUN_ID) {
        throw new V2ApiError(503, NAMED_RUN_READ_FAILURE_MESSAGE);
      }
      return failedLocalAreaReport();
    });
    mockRerun.mockRejectedValue(
      new RerunNamedRunError(409, RUN_UNDER_WAY_MESSAGE, NEW_LOCAL_AREA_RUN_ID)
    );
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then
    await waitFor(() =>
      expect(result.current.breakdown.error).toBe(NAMED_RUN_READ_FAILURE_MESSAGE)
    );
    await act(async () => {
      result.current.breakdown.retry();
    });
    await waitFor(() => expect(mockRerun).toHaveBeenCalledTimes(2));
  });

  test('given the run a refused re-run names is on other versions than the national run then the tab shows the older-versions notice', async () => {
    // Given: the named run is on a newer release than the national run the page shows.
    searchFinds(ukLocalAreaReport());
    mockListRuns.mockResolvedValue(
      runListOf(UK_LOCAL_AREA_REPORT_ID, [failedLocalAreaReport().run!])
    );
    mockFetchReport.mockImplementation(async (_country, _report, options) =>
      options?.runId === NEW_LOCAL_AREA_RUN_ID
        ? localAreaReportCalculatingOn(UK_NEWER_VERSIONS)
        : failedLocalAreaReport()
    );
    mockRerun.mockRejectedValue(
      new RerunNamedRunError(409, RUN_UNDER_WAY_MESSAGE, NEW_LOCAL_AREA_RUN_ID)
    );
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: ukNationalReport(), enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );
    await waitFor(() => expect(result.current.breakdown.status).toBe('error'));

    // When
    await act(async () => {
      result.current.breakdown.retry();
    });

    // Then
    await waitFor(() => expect(result.current.blocked?.reason).toBe('older_versions'));
  });

  test('given a budget window’s year then the key search finds only the window, and the year’s local-area report is created', async () => {
    // Given: a window year read carries the window's key, which no local-area report shares.
    const windowYear = ukNationalReport({ id: UK_BUDGET_WINDOW_REPORT_ID, year: 2027 });
    mockFind.mockResolvedValue([{ ...v2BudgetWindowReport(), id: UK_BUDGET_WINDOW_REPORT_ID }]);
    mockSubmit.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));
    mockFetchReport.mockResolvedValue(calculatingLocalAreaReport(NEW_LOCAL_AREA_RUN_ID));

    // When
    const { result } = renderHook(
      () => useV2LocalAreaReport({ national: windowYear, enabled: true }),
      { wrapper: wrapperFor(createQueryClient()) }
    );

    // Then
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledWith(windowYear, READER_CLIENT));
    expect(mockListRuns).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.breakdown.status).toBe('computing'));
  });
});
