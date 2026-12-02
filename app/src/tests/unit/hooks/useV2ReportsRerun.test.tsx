import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { UNAUTHENTICATED_USER_HEADER } from '@/api/v2UserClient';
import { CountryProvider } from '@/contexts/CountryContext';
import { ReportRerunContext, type ReportRerun } from '@/contexts/ReportRerunContext';
import { useV2BudgetWindow, useV2Report, v2ReportQueryKeys } from '@/hooks/useV2Reports';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { getBrowserUserId } from '@/libs/auth/browserUser';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_ECONOMY_REPORT_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

/** A run of a report the page shows, other than API v2's default. */
const SHOWN_RUN_ID = 'd4e5f6a7-b8c9-4d0e-8f1a-2b3c4d5e6f7a';

const failedWindow = () =>
  v2BudgetWindowReport({
    status: 'failed',
    run: v2BudgetWindowRun({ status: 'failed', error_message: 'The worker was lost.' }),
  });

function wrapperFor({
  auth = makeAuthValue(),
  reportRerun = null,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
}: {
  auth?: AuthContextValue;
  reportRerun?: ReportRerun | null;
  queryClient?: QueryClient;
} = {}) {
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthTestProvider value={auth}>
        <CountryProvider value="us">
          <ReportRerunContext.Provider value={reportRerun}>{children}</ReportRerunContext.Provider>
        </CountryProvider>
      </AuthTestProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useV2Report by run', () => {
  test('given a run then the report is read at that run, as the reader', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [`/v2/reports/${V2_ECONOMY_REPORT_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // When
    const { result } = renderHook(
      () => useV2Report('us', V2_ECONOMY_REPORT_ID, { runId: SHOWN_RUN_ID }),
      { wrapper: wrapperFor({ queryClient }) }
    );

    // Then
    await waitFor(() => expect(result.current.report).toBeDefined());
    const [read] = requestsTo(fetchStub, `/v2/reports/${V2_ECONOMY_REPORT_ID}`);
    expect(read.searchParams.get('run_id')).toBe(SHOWN_RUN_ID);
    const request = fetchStub.mock.calls[0][0] as Request;
    expect(request.headers.get(UNAUTHENTICATED_USER_HEADER)).toBe(getBrowserUserId());
    expect(
      queryClient.getQueryData(v2ReportQueryKeys.report('us', V2_ECONOMY_REPORT_ID, SHOWN_RUN_ID))
    ).toBeDefined();
  });

  test('given no run then the report is read at API v2’s default run', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [`/v2/reports/${V2_ECONOMY_REPORT_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    const { result } = renderHook(() => useV2Report('us', V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(),
    });

    // Then
    await waitFor(() => expect(result.current.report).toBeDefined());
    const [read] = requestsTo(fetchStub, `/v2/reports/${V2_ECONOMY_REPORT_ID}`);
    expect(read.searchParams.has('run_id')).toBe(false);
  });
});

describe('useV2BudgetWindow inside a report page', () => {
  test('given the page shows a run of the window then the window is read at that run', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [`/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(v2BudgetWindowReport())),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2BudgetWindow('us', V2_BUDGET_WINDOW_REPORT_ID, { enabled: true, runId: SHOWN_RUN_ID }),
      { wrapper: wrapperFor() }
    );

    // Then
    await waitFor(() => expect(result.current.data).toBeDefined());
    const reads = requestsTo(fetchStub, `/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`);
    expect(reads.map((read) => read.searchParams.get('run_id'))).toEqual([SHOWN_RUN_ID]);
  });

  test('given a failed window then trying again re-runs the page’s report and submits nothing', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [`/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(failedWindow())),
    });
    const rerun = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(
      () => useV2BudgetWindow('us', V2_BUDGET_WINDOW_REPORT_ID, { enabled: true }),
      { wrapper: wrapperFor({ reportRerun: { state: { status: 'idle' }, rerun, canRerun: true } }) }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));

    // When
    await result.current.refetch();

    // Then
    expect(rerun).toHaveBeenCalledWith({ force: false });
    const posts = fetchStub.mock.calls
      .map(([input]) => input as Request)
      .filter((request) => request.method === 'POST');
    expect(posts).toHaveLength(0);
  });
  test('given a failed window that names no region then trying again still re-runs the page’s report', async () => {
    // Given
    stubPublicApiFetch({
      [`/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`]: () =>
        jsonResponse(v2ItemEnvelope({ ...failedWindow(), region_code: null })),
    });
    const rerun = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(
      () => useV2BudgetWindow('us', V2_BUDGET_WINDOW_REPORT_ID, { enabled: true }),
      { wrapper: wrapperFor({ reportRerun: { state: { status: 'idle' }, rerun, canRerun: true } }) }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));

    // When
    await result.current.refetch();

    // Then
    expect(rerun).toHaveBeenCalledWith({ force: false });
  });

  test('given a reader who may not re-run the report then trying a failed window again reads it again', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [`/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(failedWindow())),
    });
    const rerun = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(
      () => useV2BudgetWindow('us', V2_BUDGET_WINDOW_REPORT_ID, { enabled: true }),
      {
        wrapper: wrapperFor({
          reportRerun: { state: { status: 'idle' }, rerun, canRerun: false },
        }),
      }
    );
    await waitFor(() => expect(result.current.data?.status).toBe('error'));
    const readsBefore = requestsTo(fetchStub, `/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`).length;

    // When
    await result.current.refetch();

    // Then
    expect(rerun).not.toHaveBeenCalled();
    expect(requestsTo(fetchStub, `/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`).length).toBe(
      readsBefore + 1
    );
    const posts = fetchStub.mock.calls
      .map(([input]) => input as Request)
      .filter((request) => request.method === 'POST');
    expect(posts).toHaveLength(0);
  });

  test('given the page’s re-run calculating then a failed window shows as calculating', async () => {
    // Given
    stubPublicApiFetch({
      [`/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(failedWindow())),
    });

    // When
    const { result } = renderHook(
      () => useV2BudgetWindow('us', V2_BUDGET_WINDOW_REPORT_ID, { enabled: true }),
      {
        wrapper: wrapperFor({
          reportRerun: {
            state: { status: 'running', force: false },
            rerun: vi.fn(),
            canRerun: true,
          },
        }),
      }
    );

    // Then
    await waitFor(() => expect(result.current.data?.status).toBe('error'));
    expect(result.current.isFetching).toBe(true);
  });
});
