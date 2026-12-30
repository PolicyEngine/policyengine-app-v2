import type { ReactNode } from 'react';
import { focusManager, onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID, type V2EconomyReportItem } from '@/api/v2Reports';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { V2BudgetWindowContext } from '@/contexts/V2BudgetWindowContext';
import { useBudgetWindow } from '@/hooks/useBudgetWindow';
import {
  useNewestV2ReportRun,
  useV2Report,
  useV2ReportYearEconomies,
  useV2WindowYearEconomies,
} from '@/hooks/useV2Reports';
import { comparisonReports, forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_REGION,
  V2_REPORT_RUN_ID,
  V2_SECOND_YEAR_REPORT_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2BudgetWindowYear,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  hideBrowserTab,
  restoreBrowserTabTracking,
} from '@/tests/fixtures/libs/queries/browserTabMocks';

const WINDOW = { region: V2_REPORT_REGION, startYear: 2026, windowSize: 3 };
const COMPARISON = {
  countryId: 'us',
  regionCode: V2_REPORT_REGION,
  baselinePolicyId: null,
  reformPolicyId: V2_REFORM_POLICY_ID,
};
const reportPath = (reportId: string) => `/v2/reports/${reportId}`;
/** A window run started again: a new run, every year waiting. */
const NEW_WINDOW_RUN_ID = '6b7c8d9e-0f1a-4b2c-93d4-5e6f7a8b9c0e';
const windowStartedAgain = () =>
  v2BudgetWindowReport({
    status: 'pending',
    run: v2BudgetWindowRun({
      id: NEW_WINDOW_RUN_ID,
      status: 'pending',
      started_at: null,
      years: [2026, 2027, 2028].map((year) =>
        v2BudgetWindowYear(year, { status: 'pending', started_at: null, completed_at: null })
      ),
    }),
  });

/**
 * Wraps a hook in a query client and, when given, the routes the shown
 * report is on and the budget-window report the page shows.
 */
function wrapperFor(
  routes?: 'v1' | 'v2',
  windowReportId: string | null = null,
  queryClient = testQueryClient()
) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <V2BudgetWindowContext.Provider value={windowReportId}>
        {routes ? (
          <ReportCalculationRoutesContext.Provider value={routes}>
            {children}
          </ReportCalculationRoutesContext.Provider>
        ) : (
          children
        )}
      </V2BudgetWindowContext.Provider>
    </QueryClientProvider>
  );
}

/** The POST /v2/reports bodies the stub received. */
async function submittedBodies(fetchStub: ReturnType<typeof stubPublicApiFetch>) {
  const requests = fetchStub.mock.calls
    .map(([input]) => input as Request)
    .filter(
      (request) =>
        request.method === 'POST' && publicApiPathOf(new URL(request.url)) === '/v2/reports'
    );
  return Promise.all(requests.map((request) => request.clone().json()));
}

beforeEach(() => {
  forgetComparisonReports();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useBudgetWindow on a v2 report', () => {
  test("given the page's budget-window report then the window is read from it, and nothing is submitted", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2FinishedBudgetWindowReport())),
    });

    // When
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID) }
    );

    // Then
    await waitFor(() => expect(result.current.data?.status).toBe('ok'));
    expect(result.current.data?.result?.totals.budgetaryImpact).toBe(-6e9);
    expect(await submittedBodies(fetchStub)).toEqual([]);
  });

  test('given no budget-window report on the page then nothing is read or submitted', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2') }
    );

    // Then
    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'));
    expect(result.current.data).toBeUndefined();
    expect(fetchStub).not.toHaveBeenCalled();
  });

  test('given a v1 report then the v1 budget-window route is asked, as before', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderHook(
      () =>
        useBudgetWindow('us', '98557', '2', { ...WINDOW, region: 'state/ca' }, { enabled: true }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, '/us/economy/98557/over/2/budget-window')).toHaveLength(1)
    );
    expect(requestsTo(fetchStub, '/v2/reports')).toHaveLength(0);
  });
});

describe('useV2Report', () => {
  test('given a running report then it is read again until its run succeeds', async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse(
          v2ItemEnvelope(reads === 1 ? v2RunningEconomyReport() : v2EconomyReport())
        );
      },
    });

    // When
    const { result } = renderHook(
      () => useV2Report('us', V2_ECONOMY_REPORT_ID, { pollIntervalMs: 10 }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current.state?.status).toBe('complete'));
    expect(reads).toBe(2);
    expect(result.current.state?.output).not.toBeNull();
  });

  test('given a report that does not exist then it says not found without asking again', async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse({ status: 'error', message: 'Report not found' }, 404);
      },
    });

    // When
    const { result } = renderHook(() => useV2Report('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(),
    });

    // Then
    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(reads).toBe(1);
  });

  test('given a failed window with a year still running then it is read again until that year finishes', async () => {
    // Given: 2028 failed, which fails the window, while 2026 still ran
    let reads = 0;
    const windowRead = (firstYearStatus: 'running' | 'succeeded') =>
      v2BudgetWindowReport({
        status: 'failed',
        run: v2BudgetWindowRun({
          status: 'failed',
          error_message: '2028 failed',
          years: [
            v2BudgetWindowYear(2026, { status: firstYearStatus }),
            v2BudgetWindowYear(2027),
            v2BudgetWindowYear(2028, { status: 'failed', error_message: '2028 failed' }),
          ],
        }),
      });
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse(v2ItemEnvelope(windowRead(reads === 1 ? 'running' : 'succeeded')));
      },
    });

    // When
    renderHook(() => useV2Report('us', V2_BUDGET_WINDOW_REPORT_ID, { pollIntervalMs: 10 }), {
      wrapper: wrapperFor(),
    });

    // Then
    await waitFor(() => expect(reads).toBe(2));
  });

  test('given a run then the report is read at that run', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    const { result } = renderHook(
      () => useV2Report('us', V2_ECONOMY_REPORT_ID, { runId: V2_REPORT_RUN_ID }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current.state?.status).toBe('complete'));
    expect(
      requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID)).map((url) =>
        url.searchParams.get('run_id')
      )
    ).toEqual([V2_REPORT_RUN_ID]);
  });

  test('given two runs of one report then each is read at its own run and kept apart', async () => {
    // Given: the report answers the run each read names
    stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: (url: URL) =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({ run: v2EconomyRun({ id: url.searchParams.get('run_id')! }) })
          )
        ),
    });
    const queryClient = testQueryClient();

    // When
    const { result } = renderHook(
      () => ({
        firstRun: useV2Report('us', V2_ECONOMY_REPORT_ID, { runId: V2_REPORT_RUN_ID }),
        otherRun: useV2Report('us', V2_ECONOMY_REPORT_ID, { runId: V2_OTHER_REPORT_RUN_ID }),
      }),
      { wrapper: wrapperFor(undefined, null, queryClient) }
    );

    // Then
    await waitFor(() =>
      expect(result.current.otherRun.report?.run?.id).toBe(V2_OTHER_REPORT_RUN_ID)
    );
    expect(result.current.firstRun.report?.run?.id).toBe(V2_REPORT_RUN_ID);
  });

  test('given a budget-window report then it is read as one, not taken for a missing report', async () => {
    // Given
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2FinishedBudgetWindowReport())),
    });

    // When
    const { result } = renderHook(() => useV2Report('us', V2_BUDGET_WINDOW_REPORT_ID), {
      wrapper: wrapperFor(),
    });

    // Then
    await waitFor(() => expect(result.current.report?.kind).toBe('budget_window'));
    expect(result.current.notFound).toBe(false);
  });
});

describe('useV2WindowYearEconomies', () => {
  const yearPath = reportPath(V2_BUDGET_WINDOW_REPORT_ID);
  const yearReads = (fetchStub: ReturnType<typeof stubPublicApiFetch>, year: string) =>
    requestsTo(fetchStub, yearPath).filter((url) => url.searchParams.get('year') === year);

  test("given a year that succeeded then its full result is read for that year at the window's run", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [yearPath]: (url: URL) =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              id: V2_BUDGET_WINDOW_REPORT_ID,
              year: Number(url.searchParams.get('year')),
            })
          )
        ),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2WindowYearEconomies({
          countryId: 'us',
          window: v2BudgetWindowReport(),
          years: ['2026'],
          retryWindow: vi.fn(),
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2026']?.status).toBe('complete'));
    expect(result.current['2026']?.output).not.toBeNull();
    const [read] = yearReads(fetchStub, '2026');
    expect(read.searchParams.get('run_id')).toBe(V2_BUDGET_WINDOW_RUN_ID);
  });

  test('given years still calculating then nothing is read for them, and they show as calculating', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    const { result } = renderHook(
      () =>
        useV2WindowYearEconomies({
          countryId: 'us',
          window: v2BudgetWindowReport(),
          years: ['2027', '2028'],
          retryWindow: vi.fn(),
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    expect(result.current['2027']?.status).toBe('pending');
    expect(result.current['2028']?.status).toBe('pending');
    expect(fetchStub).not.toHaveBeenCalled();
  });

  test('given a finished year whose result cannot be read then it says the read failed, and trying again reads it again', async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => {
        reads += 1;
        return reads === 1
          ? jsonResponse({ status: 'error', message: 'Not found' }, 404)
          : jsonResponse(v2ItemEnvelope(v2EconomyReport({ id: V2_BUDGET_WINDOW_REPORT_ID })));
      },
    });
    const retryWindow = vi.fn();
    const { result } = renderHook(
      () =>
        useV2WindowYearEconomies({
          countryId: 'us',
          window: v2BudgetWindowReport(),
          years: ['2026'],
          retryWindow,
        }),
      { wrapper: wrapperFor() }
    );
    await waitFor(() => expect(result.current['2026']?.readError).toBeTruthy());

    // When
    await act(async () => {
      await result.current['2026']?.retry();
    });

    // Then
    await waitFor(() => expect(result.current['2026']?.status).toBe('complete'));
    expect(result.current['2026']?.readError).toBeNull();
    expect(retryWindow).not.toHaveBeenCalled();
  });

  test('given a year waiting for a free slot then it says it waits, with no start time', () => {
    // Given: 2028 has not started; five years of a window calculate at a time
    stubPublicApiFetch();

    // When
    const { result } = renderHook(
      () =>
        useV2WindowYearEconomies({
          countryId: 'us',
          window: v2BudgetWindowReport(),
          years: ['2028'],
          retryWindow: vi.fn(),
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    expect(result.current['2028']).toMatchObject({ status: 'pending', queued: true });
    expect(result.current['2028']?.startedAt).toBeUndefined();
  });

  test('given a year calculating then its start time is when its run started, not when it was made', () => {
    // Given
    const startedAt = '2026-10-29T12:05:00Z';
    stubPublicApiFetch();
    const window = v2BudgetWindowReport({
      run: v2BudgetWindowRun({
        years: [
          v2BudgetWindowYear(2026),
          v2BudgetWindowYear(2027, {
            status: 'running',
            created_at: '2026-10-29T12:00:00Z',
            started_at: startedAt,
            completed_at: null,
          }),
          v2BudgetWindowYear(2028, { status: 'pending', started_at: null, completed_at: null }),
        ],
      }),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2WindowYearEconomies({
          countryId: 'us',
          window,
          years: ['2027'],
          retryWindow: vi.fn(),
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    expect(result.current['2027']).toMatchObject({
      status: 'pending',
      queued: false,
      startedAt: Date.parse(startedAt),
    });
  });

  test('given a finished year whose result is still being read then it has no start time', () => {
    // Given: the year finished long ago; its result is not read yet
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => new Promise<Response>(() => {}),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2WindowYearEconomies({
          countryId: 'us',
          window: v2FinishedBudgetWindowReport(),
          years: ['2027'],
          retryWindow: vi.fn(),
        }),
      { wrapper: wrapperFor() }
    );

    // Then: its bar, shown while the result loads, starts at 0, not at the year's start
    expect(result.current['2027']).toMatchObject({ status: 'pending', queued: false });
    expect(result.current['2027']?.startedAt).toBeUndefined();
  });

  test("given a failed year then it shows that year's error, reads nothing, and trying again retries the window", async () => {
    // Given
    const fetchStub = stubPublicApiFetch();
    const retryWindow = vi.fn();
    const window = v2BudgetWindowReport({
      status: 'failed',
      run: v2BudgetWindowRun({
        status: 'failed',
        error_message: 'The window failed',
        years: [
          v2BudgetWindowYear(2026),
          v2BudgetWindowYear(2027, { status: 'failed', error_message: '2027 ran out of memory' }),
          v2BudgetWindowYear(2028, { status: 'failed', error_message: null }),
        ],
      }),
    });
    const { result } = renderHook(
      () =>
        useV2WindowYearEconomies({
          countryId: 'us',
          window,
          years: ['2027', '2028'],
          retryWindow,
        }),
      { wrapper: wrapperFor() }
    );

    // When
    act(() => result.current['2027']?.retry());

    // Then
    expect(result.current['2027']).toMatchObject({
      status: 'error',
      message: '2027 ran out of memory',
    });
    expect(result.current['2028']).toMatchObject({ status: 'error', message: 'The window failed' });
    expect(retryWindow).toHaveBeenCalledTimes(1);
    expect(fetchStub).not.toHaveBeenCalled();
  });
});

describe('useV2ReportYearEconomies', () => {
  test('given a year asked for then an economy report of the comparison is submitted for it and read', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () =>
        jsonResponse(
          v2ItemEnvelope(v2EconomyReport({ id: V2_SECOND_YEAR_REPORT_ID, year: 2027 })),
          201
        ),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('complete'));
    expect((await submittedBodies(fetchStub)).map((body) => [body.kind, body.year])).toEqual([
      ['economy', 2027],
    ]);
    expect(comparisonReports.year(COMPARISON, 2027)).toEqual({
      reportId: V2_SECOND_YEAR_REPORT_ID,
      runId: V2_REPORT_RUN_ID,
    });
  });

  test('given a year already submitted this session then its report is read again', async () => {
    // Given
    comparisonReports.rememberYear(COMPARISON, 2027, {
      reportId: V2_SECOND_YEAR_REPORT_ID,
      runId: V2_REPORT_RUN_ID,
    });
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_SECOND_YEAR_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2RunningEconomyReport({ id: V2_SECOND_YEAR_REPORT_ID }))),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('pending'));
    await waitFor(() =>
      expect(requestsTo(fetchStub, reportPath(V2_SECOND_YEAR_REPORT_ID)).length).toBeGreaterThan(0)
    );
    expect(await submittedBodies(fetchStub)).toEqual([]);
  });

  describe('with a run on an older model version that succeeded', () => {
    /**
     * API v2 after a model release: submitting the year starts a run on the
     * new version, and a read that names no run answers the newest run that
     * succeeded, which is the old version's until the new run finishes.
     */
    function reportWithAnOlderRun({ newRunReads }: { newRunReads: V2EconomyReportItem[] }) {
      const readsOfNewRun = [...newRunReads];
      return stubPublicApiFetch({
        '/v2/reports': () => jsonResponse(v2ItemEnvelope(newRunReads[0]), 201),
        [reportPath(V2_ECONOMY_REPORT_ID)]: (url) => {
          const namesNewRun = url.searchParams.get('run_id') === V2_OTHER_REPORT_RUN_ID;
          const answer = namesNewRun
            ? (readsOfNewRun.shift() ?? newRunReads[newRunReads.length - 1])
            : v2EconomyReport();
          return jsonResponse(v2ItemEnvelope(answer));
        },
      });
    }
    const NEW_RUN_CALCULATING = v2RunningEconomyReport({
      run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID, status: 'running', completed_at: null }),
    });
    const NEW_RUN_FINISHED = v2EconomyReport({ run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }) });
    const renderYear = () =>
      renderHook(
        () =>
          useV2ReportYearEconomies({
            countryId: 'us',
            reformPolicyId: V2_REFORM_POLICY_ID,
            baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
            region: V2_REPORT_REGION,
            years: ['2026'],
          }),
        { wrapper: wrapperFor() }
      );

    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test('given the year is submitted then the run that started is followed until it succeeds, never showing the older one', async () => {
      // Given
      const fetchStub = reportWithAnOlderRun({
        newRunReads: [NEW_RUN_CALCULATING, NEW_RUN_FINISHED],
      });
      const { result } = renderYear();
      await waitFor(() => expect(result.current['2026']?.report).toBeDefined());

      // When: the first read after the submission
      await act(() => vi.advanceTimersByTimeAsync(3000));

      // Then
      expect(result.current['2026']?.status).toBe('pending');

      // When: the next read
      await act(() => vi.advanceTimersByTimeAsync(3000));

      // Then
      await waitFor(() => expect(result.current['2026']?.status).toBe('complete'));
      expect(result.current['2026']?.report?.run?.id).toBe(V2_OTHER_REPORT_RUN_ID);
      expect(
        requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID)).map((url) =>
          url.searchParams.get('run_id')
        )
      ).toEqual([V2_OTHER_REPORT_RUN_ID, V2_OTHER_REPORT_RUN_ID]);
    });

    test('given the year is shown again later this session, its answer no longer kept, then the run that started is read', async () => {
      // Given
      reportWithAnOlderRun({ newRunReads: [NEW_RUN_CALCULATING] });
      const firstView = renderYear();
      await waitFor(() => expect(firstView.result.current['2026']?.report).toBeDefined());
      firstView.unmount();

      // When: shown again with nothing cached
      const { result } = renderYear();

      // Then
      await waitFor(() => expect(result.current['2026']?.report).toBeDefined());
      expect(result.current['2026']?.report?.run?.id).toBe(V2_OTHER_REPORT_RUN_ID);
      expect(result.current['2026']?.status).toBe('pending');
    });
  });

  test('given the API refuses the year then it is not submitted again', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () =>
        jsonResponse({ status: 'error', message: 'No region state/ca in this catalog' }, 422),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('error'));
    expect(result.current['2027']?.message).toBe('No region state/ca in this catalog');
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
  });
});

describe('trying failed v2 reports again', () => {
  const failedWindow = () =>
    v2BudgetWindowReport({
      status: 'failed',
      run: v2BudgetWindowRun({ status: 'failed', error_message: '2027 could not be calculated' }),
    });

  test("given a failed budget window then trying again submits the window's own comparison again and shows its new run", async () => {
    // Given
    let windowRead = failedWindow();
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(windowRead)),
      '/v2/reports': () => {
        windowRead = windowStartedAgain();
        return jsonResponse(v2ItemEnvelope(windowRead), 201);
      },
    });
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID) }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));

    // When
    await act(() => result.current.refetch());

    // Then
    await waitFor(() => expect(result.current.data?.status).toBe('computing'));
    expect(await submittedBodies(fetchStub)).toEqual([
      {
        kind: 'budget_window',
        country_id: 'us',
        year: 2026,
        budget_window_size: 3,
        region_code: V2_REPORT_REGION,
        baseline: {},
        reform: { policy_id: V2_REFORM_POLICY_ID },
      },
    ]);
  });

  test("given trying again answers another report then the page's window is left as it was", async () => {
    // Given: API v2 finds or makes another report for the same request (its key changed)
    const OTHER_WINDOW_ID = '9c4e5f6a-7b8c-4d9e-a0f1-2b3c4d5e6f7a';
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(failedWindow())),
      '/v2/reports': () =>
        jsonResponse(v2ItemEnvelope(v2BudgetWindowReport({ id: OTHER_WINDOW_ID })), 201),
    });
    const statusesShown: Array<string | undefined> = [];
    const { result } = renderHook(
      () => {
        const window = useBudgetWindow(
          'us',
          V2_REFORM_POLICY_ID,
          V2_CURRENT_LAW_POLICY_ID,
          WINDOW,
          { enabled: true }
        );
        statusesShown.push(window.data?.status);
        return window;
      },
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID) }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));

    // When
    await act(() => result.current.refetch());

    // Then: the other report is never shown as the page's window
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
    expect(result.current.data?.status).toBe('error');
    expect(statusesShown).not.toContain('computing');
  });

  test('given a failed window still read while its years finish then it reads as failed throughout, not as calculating', async () => {
    // Given: 2028 failed while 2026 still runs, so the window is read again
    let reads = 0;
    let finishRead = () => {};
    const failedWhileRunning = v2BudgetWindowReport({
      status: 'failed',
      run: v2BudgetWindowRun({
        status: 'failed',
        error_message: '2028 failed',
        years: [
          v2BudgetWindowYear(2026, { status: 'running', completed_at: null }),
          v2BudgetWindowYear(2027),
          v2BudgetWindowYear(2028, { status: 'failed', error_message: '2028 failed' }),
        ],
      }),
    });
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: async () => {
        reads += 1;
        if (reads > 1) {
          await new Promise<void>((resolve) => {
            finishRead = resolve;
          });
        }
        return jsonResponse(v2ItemEnvelope(failedWhileRunning));
      },
    });
    const queryClient = testQueryClient();
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID, queryClient) }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));

    // When: the next read is under way
    act(() => {
      void queryClient.refetchQueries({ queryKey: ['v2-report'] });
    });
    await waitFor(() => expect(reads).toBe(2));

    // Then
    expect(result.current.isFetching).toBe(false);
    expect(result.current.data?.status).toBe('error');
    act(() => finishRead());
  });

  test('given a window that failed for a reason trying again cannot fix then trying again reads it again and submits nothing', async () => {
    // Given
    let reads = 0;
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse(
          v2ItemEnvelope(
            v2BudgetWindowReport({
              status: 'failed',
              run: v2BudgetWindowRun({
                status: 'failed',
                error_message:
                  'Economy failed (422): The reform sets a parameter the model does not have',
              }),
            })
          )
        );
      },
    });
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID) }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));

    // When
    await act(() => result.current.refetch());

    // Then
    expect(reads).toBe(2);
    expect(await submittedBodies(fetchStub)).toEqual([]);
  });

  test('given trying again from two views at once then the window is submitted once', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(failedWindow())),
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(windowStartedAgain()), 201),
    });
    const { result } = renderHook(
      () => [
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      ],
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID) }
    );
    await waitFor(() => expect(result.current[0].data?.status).toBe('error'));

    // When
    await act(async () => {
      await Promise.all([result.current[0].refetch(), result.current[1].refetch()]);
    });

    // Then
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
  });

  test('given a finished window whose read again fails then it still reads as finished, not failed', async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => {
        reads += 1;
        return reads === 1
          ? jsonResponse(v2ItemEnvelope(v2FinishedBudgetWindowReport()))
          : jsonResponse({ status: 'error', message: 'Not found' }, 404);
      },
    });
    const queryClient = testQueryClient();
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID, queryClient) }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('ok'));

    // When
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ['v2-report'] });
    });

    // Then: the read failed, but the window keeps what it read
    await waitFor(() =>
      expect(
        queryClient.getQueryState(['v2-report', 'us', V2_BUDGET_WINDOW_REPORT_ID, null])?.status
      ).toBe('error')
    );
    expect(reads).toBe(2);
    expect(result.current.isError).toBe(false);
    expect(result.current.data?.status).toBe('ok');
  });

  test('given trying a failed window again fails on the server then it is sent once and the failure still shows', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(failedWindow())),
      '/v2/reports': () => jsonResponse({ status: 'error', message: 'Unavailable' }, 503),
    });
    const { result } = renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID) }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));

    // When
    await act(() => result.current.refetch());

    // Then
    await waitFor(() => expect(result.current.isFetching).toBe(false));
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
    expect(result.current.data?.status).toBe('error');
  });

  test("given a year's submission fails on the server then it is not sent again", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      '/v2/reports': () => jsonResponse({ status: 'error', message: 'Unavailable' }, 503),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('error'));
    expect(await submittedBodies(fetchStub)).toHaveLength(1);
  });
});

describe('API v2 reports read again while the tab is hidden', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    restoreBrowserTabTracking();
    vi.useRealTimers();
  });

  test('given the tab hidden while a report calculates then it is still read again', async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()));
      },
    });
    hideBrowserTab();
    renderHook(() => useV2Report('us', V2_ECONOMY_REPORT_ID, { pollIntervalMs: 1000 }), {
      wrapper: wrapperFor(),
    });
    await waitFor(() => expect(reads).toBe(1));

    // When
    await act(() => vi.advanceTimersByTimeAsync(1000 * 2));

    // Then
    expect(reads).toBeGreaterThanOrEqual(3);
  });

  test('given the tab hidden and a read fails while a report calculates then the next reads still go out', async () => {
    // Given: the second read fails, as a gateway's 502 does
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => {
        reads += 1;
        return reads === 2
          ? jsonResponse({ status: 'error', message: 'Bad gateway' }, 502)
          : jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()));
      },
    });
    hideBrowserTab();
    renderHook(() => useV2Report('us', V2_ECONOMY_REPORT_ID, { pollIntervalMs: 1000 }), {
      wrapper: wrapperFor(),
    });
    await waitFor(() => expect(reads).toBe(1));

    // When
    await act(() => vi.advanceTimersByTimeAsync(1000 * 3));

    // Then: the failed read was not held back as a retry until the tab is shown
    expect(reads).toBeGreaterThanOrEqual(3);
  });

  test("given the tab hidden while the page's budget window calculates then it is still read again", async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()));
      },
    });
    hideBrowserTab();
    renderHook(
      () =>
        useBudgetWindow('us', V2_REFORM_POLICY_ID, V2_CURRENT_LAW_POLICY_ID, WINDOW, {
          enabled: true,
        }),
      { wrapper: wrapperFor('v2', V2_BUDGET_WINDOW_REPORT_ID) }
    );
    await waitFor(() => expect(reads).toBe(1));

    // When: two of the window's read intervals
    await act(() => vi.advanceTimersByTimeAsync(5000 * 2));

    // Then
    expect(reads).toBeGreaterThanOrEqual(3);
  });

  test("given the tab hidden and a read fails while a bill's year calculates then the next reads still go out", async () => {
    // Given: the first read after the submission fails
    let reads = 0;
    stubPublicApiFetch({
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()), 201),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => {
        reads += 1;
        return reads === 1
          ? jsonResponse({ status: 'error', message: 'Bad gateway' }, 502)
          : jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()));
      },
    });
    hideBrowserTab();
    renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2026'],
        }),
      { wrapper: wrapperFor() }
    );

    // When: three of a report's read intervals after its submission
    await act(() => vi.advanceTimersByTimeAsync(3000 * 3));

    // Then
    expect(reads).toBeGreaterThanOrEqual(2);
  });

  test("given the tab hidden while a bill's year calculates then it is still read again", async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()), 201),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => {
        reads += 1;
        return jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()));
      },
    });
    hideBrowserTab();
    renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2026'],
        }),
      { wrapper: wrapperFor() }
    );

    // When: two of a report's read intervals after its submission
    await act(() => vi.advanceTimersByTimeAsync(3000 * 2));

    // Then
    expect(reads).toBeGreaterThanOrEqual(2);
  });
});

describe('useNewestV2ReportRun', () => {
  const runsPath = `${reportPath(V2_ECONOMY_REPORT_ID)}/runs`;
  /** API v2's list of the report's runs, newest first. */
  const runList = (...runIds: string[]) =>
    jsonResponse({
      status: 'ok',
      message: null,
      result: {
        report_id: V2_ECONOMY_REPORT_ID,
        kind: 'economy',
        items: runIds.map((runId) => v2EconomyRun({ id: runId })),
        current_versions: {
          country_package_version: v2EconomyRun().country_package_version,
          policyengine_version: v2EconomyRun().policyengine_version,
        },
      },
    });

  afterEach(() => {
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
    restoreBrowserTabTracking();
  });

  test('given a newer run once the tab is shown again then it keeps the run it opened, reading the runs once', async () => {
    // Given
    let newestRunId = V2_REPORT_RUN_ID;
    const fetchStub = stubPublicApiFetch({ [runsPath]: () => runList(newestRunId) });
    const { result } = renderHook(() => useNewestV2ReportRun('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(),
    });
    await waitFor(() => expect(result.current.runId).toBe(V2_REPORT_RUN_ID));

    // When: someone else's submission adds a newer run, and the tab is hidden and shown again
    newestRunId = V2_OTHER_REPORT_RUN_ID;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    // Then
    expect(result.current.runId).toBe(V2_REPORT_RUN_ID);
    expect(requestsTo(fetchStub, runsPath)).toHaveLength(1);
  });

  test('given the link opened again then it reads the newest run anew, showing no earlier answer', async () => {
    // Given: the link was open once, and its run read
    const queryClient = testQueryClient();
    let newestRunId = V2_REPORT_RUN_ID;
    stubPublicApiFetch({ [runsPath]: () => runList(newestRunId) });
    const first = renderHook(() => useNewestV2ReportRun('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(undefined, null, queryClient),
    });
    await waitFor(() => expect(first.result.current.runId).toBe(V2_REPORT_RUN_ID));
    first.unmount();
    newestRunId = V2_OTHER_REPORT_RUN_ID;
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    // When
    const second = renderHook(() => useNewestV2ReportRun('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(undefined, null, queryClient),
    });

    // Then
    expect(second.result.current).toMatchObject({ runId: null, isLoading: true });
    await waitFor(() => expect(second.result.current.runId).toBe(V2_OTHER_REPORT_RUN_ID));
  });

  test('given a read again that fails then the run read first stays, with no error', async () => {
    // Given
    let answer = () => runList(V2_REPORT_RUN_ID);
    stubPublicApiFetch({ [runsPath]: () => answer() });
    const { result } = renderHook(() => useNewestV2ReportRun('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(),
    });
    await waitFor(() => expect(result.current.runId).toBe(V2_REPORT_RUN_ID));

    // When
    answer = () => jsonResponse(v2ErrorBody('Report not found'), 404);
    await act(async () => {
      await result.current.refetch();
    });
    // The query tells the hook of the failure after the read settles.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    // Then
    expect(result.current).toMatchObject({
      runId: V2_REPORT_RUN_ID,
      error: null,
      notFound: false,
    });
  });

  test('given a first read that finds no report then showing the tab again reads nothing more', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [runsPath]: () => jsonResponse(v2ErrorBody('Report not found'), 404),
    });
    const { result } = renderHook(() => useNewestV2ReportRun('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(),
    });
    await waitFor(() => expect(result.current.notFound).toBe(true));

    // When
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    // Then
    expect(result.current).toMatchObject({ notFound: true, isLoading: false });
    expect(requestsTo(fetchStub, runsPath)).toHaveLength(1);
  });

  test('given a read again that fails then showing the tab again keeps the run read first', async () => {
    // Given: the run read, then a failed read again, then a newer run
    let answer = () => runList(V2_REPORT_RUN_ID);
    stubPublicApiFetch({ [runsPath]: () => answer() });
    const { result } = renderHook(() => useNewestV2ReportRun('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(),
    });
    await waitFor(() => expect(result.current.runId).toBe(V2_REPORT_RUN_ID));
    // A refused read is not tried again, so the failure is at once.
    answer = () => jsonResponse(v2ErrorBody('Unprocessable'), 422);
    await act(async () => {
      await result.current.refetch();
    });
    answer = () => runList(V2_OTHER_REPORT_RUN_ID);

    // When
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    // Then
    expect(result.current.runId).toBe(V2_REPORT_RUN_ID);
  });

  test('given a first read waiting for the network then it is still loading', async () => {
    // Given
    const queryClient = testQueryClient();
    onlineManager.setOnline(false);
    stubPublicApiFetch({ [runsPath]: () => runList(V2_REPORT_RUN_ID) });

    // When
    const { result, unmount } = renderHook(() => useNewestV2ReportRun('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(undefined, null, queryClient),
    });

    // Then
    try {
      expect(result.current).toMatchObject({ runId: null, isLoading: true, notFound: false });
    } finally {
      // The paused read must not resume once the network is back, after the test.
      unmount();
      await queryClient.cancelQueries();
      queryClient.clear();
    }
  });

  test('given a country the v2 routes do not serve then the report is not found, and nothing is read', () => {
    // Given
    const fetchStub = stubPublicApiFetch({ [runsPath]: () => runList(V2_REPORT_RUN_ID) });

    // When
    const { result } = renderHook(() => useNewestV2ReportRun('ca', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(),
    });

    // Then
    expect(result.current).toMatchObject({ runId: null, isLoading: false, notFound: true });
    expect(requestsTo(fetchStub, runsPath)).toHaveLength(0);
  });
});
