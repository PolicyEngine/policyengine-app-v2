import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { UNAUTHENTICATED_USER_HEADER } from '@/api/v2UserClient';
import { CountryProvider } from '@/contexts/CountryContext';
import { useV2PageRerun } from '@/hooks/useV2PageRerun';
import { v2ReportRunsQueryKey } from '@/hooks/useV2ReportRuns';
import { getBrowserUserId } from '@/libs/auth/browserUser';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  budgetWindowRunItem,
  CURRENT_RUN_CREATED_AT,
  CURRENT_RUN_ID,
  CURRENT_WINDOW_RUN_ID,
  currentReportRunItem,
  currentVersions,
  RERUN_BUDGET_WINDOW_REPORT_ID,
  RERUN_REPORT_ID,
  rerunBudgetWindowReport,
  rerunEconomyReport,
  resultEnvelope,
  succeededBudgetWindowReport,
  succeededEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

const POLL_MS = 20;
const reportPath = (reportId: string) => `/v2/reports/${reportId}`;
const runsPath = (reportId: string) => `/v2/reports/${reportId}/runs`;

const pendingEconomy = () =>
  rerunEconomyReport({ run: currentReportRunItem({ status: 'pending', completed_at: null }) });
const pendingWindow = () =>
  rerunBudgetWindowReport({
    run: budgetWindowRunItem({
      id: CURRENT_WINDOW_RUN_ID,
      status: 'running',
      country_package_version: currentVersions().country_package_version,
      policyengine_version: currentVersions().policyengine_version,
    }),
  });
const failedEconomy = () =>
  rerunEconomyReport({
    run: currentReportRunItem({ status: 'failed', error_message: 'The worker was lost.' }),
  });

/**
 * Answers each report's re-run with `posted`, and each read of it by its
 * new run with whatever `reads` holds for it at the time.
 */
function stubReports(
  posted: Record<string, () => Response>,
  reads: Record<string, () => unknown> = {}
) {
  const handlers: Record<string, (url: URL, request: Request) => Response> = {};
  for (const [reportId, answer] of Object.entries(posted)) {
    handlers[runsPath(reportId)] = (_url, request) =>
      request.method === 'POST' ? answer() : jsonResponse({}, 405);
  }
  for (const [reportId, read] of Object.entries(reads)) {
    handlers[reportPath(reportId)] = () => jsonResponse(resultEnvelope({ item: read() }));
  }
  return stubPublicApiFetch(handlers);
}

const postedItem = (item: unknown) => () => jsonResponse(resultEnvelope({ item }), 201);

function renderRerun(reportIds: string[], onRerunSucceeded = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const view = renderHook(
    () =>
      useV2PageRerun({
        countryId: 'us',
        reportIds,
        currentVersions: currentVersions(),
        onRerunSucceeded,
        pollIntervalMs: POLL_MS,
      }),
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          <AuthTestProvider value={makeAuthValue()}>
            <CountryProvider value="us">{children}</CountryProvider>
          </AuthTestProvider>
        </QueryClientProvider>
      ),
    }
  );
  return { ...view, onRerunSucceeded, invalidate };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useV2PageRerun', () => {
  test('given a re-run then every report is posted as the reader and the new runs are followed', async () => {
    // Given
    const fetchStub = stubReports(
      {
        [RERUN_REPORT_ID]: postedItem(pendingEconomy()),
        [RERUN_BUDGET_WINDOW_REPORT_ID]: postedItem(pendingWindow()),
      },
      { [RERUN_REPORT_ID]: pendingEconomy, [RERUN_BUDGET_WINDOW_REPORT_ID]: pendingWindow }
    );
    const { result } = renderRerun([RERUN_REPORT_ID, RERUN_BUDGET_WINDOW_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    const posts = fetchStub.mock.calls
      .map(([input]) => input as Request)
      .filter((request) => request.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(posts.map((request) => request.headers.get(UNAUTHENTICATED_USER_HEADER))).toEqual([
      getBrowserUserId(),
      getBrowserUserId(),
    ]);
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        status: 'running',
        force: false,
        versions: currentVersions(),
        detail: '0 of 2 calculations complete · Budget window: 0 of 10 years complete',
      })
    );
  });

  test('when every new run succeeds then the page is told each report’s new run, once', async () => {
    // Given
    let economyRead = pendingEconomy();
    let windowRead: unknown = pendingWindow();
    stubReports(
      {
        [RERUN_REPORT_ID]: postedItem(pendingEconomy()),
        [RERUN_BUDGET_WINDOW_REPORT_ID]: postedItem(pendingWindow()),
      },
      { [RERUN_REPORT_ID]: () => economyRead, [RERUN_BUDGET_WINDOW_REPORT_ID]: () => windowRead }
    );
    const { result, onRerunSucceeded, invalidate } = renderRerun([
      RERUN_REPORT_ID,
      RERUN_BUDGET_WINDOW_REPORT_ID,
    ]);
    await act(() => result.current.rerun({ force: false }));

    // When
    economyRead = succeededEconomyReport();
    windowRead = succeededBudgetWindowReport();

    // Then
    await waitFor(() => expect(onRerunSucceeded).toHaveBeenCalledTimes(1));
    expect(onRerunSucceeded).toHaveBeenCalledWith(
      {
        [RERUN_REPORT_ID]: CURRENT_RUN_ID,
        [RERUN_BUDGET_WINDOW_REPORT_ID]: CURRENT_WINDOW_RUN_ID,
      },
      {
        [RERUN_REPORT_ID]: succeededEconomyReport(),
        [RERUN_BUDGET_WINDOW_REPORT_ID]: succeededBudgetWindowReport(),
      },
      expect.objectContaining({ force: false })
    );
    await waitFor(() => expect(result.current.state).toEqual({ status: 'idle' }));
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: v2ReportRunsQueryKey('us', RERUN_REPORT_ID),
    });
    await new Promise((resolve) => setTimeout(resolve, POLL_MS * 3));
    expect(onRerunSucceeded).toHaveBeenCalledTimes(1);
  });

  test('given a joined run that already succeeded then the page switches without reading it again', async () => {
    // Given
    const fetchStub = stubReports({ [RERUN_REPORT_ID]: postedItem(succeededEconomyReport()) });
    const { result, onRerunSucceeded } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    await waitFor(() =>
      expect(onRerunSucceeded).toHaveBeenCalledWith(
        { [RERUN_REPORT_ID]: CURRENT_RUN_ID },
        { [RERUN_REPORT_ID]: succeededEconomyReport() },
        expect.objectContaining({ force: false })
      )
    );
    expect(requestsTo(fetchStub, reportPath(RERUN_REPORT_ID))).toHaveLength(0);
  });

  test('given a new run fails then the re-run fails with its message and the page keeps its runs', async () => {
    // Given
    stubReports(
      { [RERUN_REPORT_ID]: postedItem(pendingEconomy()) },
      { [RERUN_REPORT_ID]: failedEconomy }
    );
    const { result, onRerunSucceeded } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'failed',
        force: false,
        message: 'The worker was lost.',
      })
    );
    expect(onRerunSucceeded).not.toHaveBeenCalled();
  });

  test('given a re-run’s runs started then their run lists are read again, before they finish', async () => {
    // Given
    stubReports(
      { [RERUN_REPORT_ID]: postedItem(pendingEconomy()) },
      { [RERUN_REPORT_ID]: pendingEconomy }
    );
    const { result, invalidate, onRerunSucceeded } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: v2ReportRunsQueryKey('us', RERUN_REPORT_ID),
    });
    expect(onRerunSucceeded).not.toHaveBeenCalled();
  });

  test('given a new run fails then its run list is read again, so the history shows it', async () => {
    // Given
    stubReports(
      { [RERUN_REPORT_ID]: postedItem(pendingEconomy()) },
      { [RERUN_REPORT_ID]: failedEconomy }
    );
    const { result, invalidate } = renderRerun([RERUN_REPORT_ID]);
    await act(() => result.current.rerun({ force: false }));
    invalidate.mockClear();

    // When
    await waitFor(() => expect(result.current.state.status).toBe('failed'));

    // Then
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: v2ReportRunsQueryKey('us', RERUN_REPORT_ID),
    });
  });

  test('given a re-run already under way then another call starts nothing', async () => {
    // Given
    const fetchStub = stubReports(
      { [RERUN_REPORT_ID]: postedItem(pendingEconomy()) },
      { [RERUN_REPORT_ID]: pendingEconomy }
    );
    const { result } = renderRerun([RERUN_REPORT_ID]);
    await act(() => result.current.rerun({ force: false }));

    // When
    await act(() => result.current.rerun({ force: true }));

    // Then
    const posts = fetchStub.mock.calls
      .map(([input]) => input as Request)
      .filter((request) => request.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(result.current.state).toMatchObject({ status: 'running', force: false });
  });

  test('given a request that joins a run under way then the progress clock starts at that run’s start', async () => {
    // Given
    stubReports(
      { [RERUN_REPORT_ID]: postedItem(pendingEconomy()) },
      { [RERUN_REPORT_ID]: pendingEconomy }
    );
    const { result } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    expect(result.current.state).toMatchObject({
      status: 'running',
      startedAt: Date.parse(CURRENT_RUN_CREATED_AT),
    });
  });

  test('given the new run’s reads keep failing then the re-run fails with the read’s message', async () => {
    // Given
    stubPublicApiFetch({
      [runsPath(RERUN_REPORT_ID)]: postedItem(pendingEconomy()),
      [reportPath(RERUN_REPORT_ID)]: () =>
        jsonResponse({ status: 'error', message: 'The stored result could not be read.' }, 500),
    });
    const { result, onRerunSucceeded } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'failed',
        force: false,
        message: 'The stored result could not be read.',
      })
    );
    expect(onRerunSucceeded).not.toHaveBeenCalled();
  });

  test('given one read of the new run fails then the next one is still followed to the switch', async () => {
    // Given
    let reads = 0;
    stubPublicApiFetch({
      [runsPath(RERUN_REPORT_ID)]: postedItem(pendingEconomy()),
      [reportPath(RERUN_REPORT_ID)]: () => {
        reads += 1;
        return reads === 1
          ? jsonResponse({ status: 'error', message: 'Temporarily unavailable.' }, 503)
          : jsonResponse(resultEnvelope({ item: succeededEconomyReport() }));
      },
    });
    const { result, onRerunSucceeded } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    await waitFor(() => expect(onRerunSucceeded).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'idle' }));
  });

  test('given API v2 started the run but could not answer it (502) then the re-run follows that run', async () => {
    // Given
    stubReports(
      {
        [RERUN_REPORT_ID]: () =>
          jsonResponse(
            {
              status: 'error',
              message: 'The report cannot be read back.',
              report_id: RERUN_REPORT_ID,
              run_id: CURRENT_RUN_ID,
            },
            502
          ),
      },
      { [RERUN_REPORT_ID]: succeededEconomyReport }
    );
    const { result, onRerunSucceeded } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    await waitFor(() => expect(onRerunSucceeded).toHaveBeenCalledTimes(1));
    expect(onRerunSucceeded.mock.calls[0][0]).toEqual({ [RERUN_REPORT_ID]: CURRENT_RUN_ID });
  });

  test('given a run already under way (409 naming it) then the re-run follows that run', async () => {
    // Given
    stubReports(
      {
        [RERUN_REPORT_ID]: () =>
          jsonResponse(
            { status: 'error', message: 'run_in_progress', run_id: CURRENT_RUN_ID },
            409
          ),
      },
      { [RERUN_REPORT_ID]: pendingEconomy }
    );
    const { result } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }));

    // Then
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        status: 'running',
        runs: { [RERUN_REPORT_ID]: CURRENT_RUN_ID },
      })
    );
  });

  test('given a 502 that names no run then the re-run fails with its message', async () => {
    // Given
    stubReports({
      [RERUN_REPORT_ID]: () =>
        jsonResponse(
          {
            status: 'error',
            message: 'The answer named no window run.',
            report_id: RERUN_REPORT_ID,
            run_id: null,
          },
          502
        ),
    });
    const { result } = renderRerun([RERUN_REPORT_ID]);

    // When
    await act(() => result.current.rerun({ force: false }).catch(() => undefined));

    // Then
    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'failed',
        force: false,
        message: 'The answer named no window run.',
      })
    );
  });

  test('given API v2 refuses a forced re-run then the call rejects and the re-run fails, still forced', async () => {
    // Given
    const fetchStub = stubReports({
      [RERUN_REPORT_ID]: () =>
        jsonResponse({ status: 'error', message: 'Only an admin user may force a re-run.' }, 403),
    });
    const { result } = renderRerun([RERUN_REPORT_ID]);

    // When
    let refusal: unknown;
    await act(async () => {
      refusal = await result.current.rerun({ force: true }).catch((error: unknown) => error);
    });

    // Then
    expect(refusal).toBeInstanceOf(Error);
    expect((refusal as Error).message).toBe('Only an admin user may force a re-run.');
    const [post] = fetchStub.mock.calls.map(([input]) => input as Request);
    expect(await post.clone().json()).toEqual({ force: true, include_cliffs: false });
    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'failed',
        force: true,
        message: 'Only an admin user may force a re-run.',
      })
    );
  });

  test('given a failed re-run tried again then it runs again and follows the new runs', async () => {
    // Given
    let posted = () =>
      jsonResponse({ status: 'error', message: 'The simulation service is unavailable.' }, 503);
    stubReports({ [RERUN_REPORT_ID]: () => posted() }, { [RERUN_REPORT_ID]: pendingEconomy });
    const { result } = renderRerun([RERUN_REPORT_ID]);
    await act(() => result.current.rerun({ force: false }).catch(() => undefined));
    await waitFor(() => expect(result.current.state.status).toBe('failed'));

    // When
    posted = postedItem(pendingEconomy());
    await act(() => result.current.rerun({ force: false }));

    // Then
    await waitFor(() => expect(result.current.state.status).toBe('running'));
  });
});
