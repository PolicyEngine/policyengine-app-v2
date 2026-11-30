import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { UNAUTHENTICATED_USER_HEADER } from '@/api/v2UserClient';
import ReportCalculationError from '@/components/flagship/report/ReportCalculationError';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { getBrowserUserId } from '@/libs/auth/browserUser';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  V2_SECOND_YEAR_REPORT_ID,
  v2BudgetWindowRun,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { mockMeItem } from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';

/** App v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: () => undefined,
}));

vi.mock('@/hooks/useReportValidationSnapshot', () => ({
  useReportValidationSnapshot: () => undefined,
}));

vi.mock('@/components/flagship/CalibrationMatches', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/CalibrationMatches')>()),
  useCalibrationMatches: () => null,
}));

vi.mock('@/components/flagship/report/ReportCalculationError', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/components/flagship/report/ReportCalculationError')>();
  return { default: vi.fn(actual.default) };
});

vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

const CTC_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
/** The versions API v2 runs now: newer than the fixtures' runs. */
const NEW_VERSIONS = { country_package_version: '1.430.0', policyengine_version: '4.20.0' };
const NEW_VERSIONS_TEXT = 'PolicyEngine.py 4.20.0, policyengine-us 1.430.0';
const OLD_LINE =
  'Calculated with PolicyEngine.py 4.18.11, policyengine-us 1.420.0 on October 29, 2026';
const NEW_RUN_ID = 'e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b';
const NEW_WINDOW_RUN_ID = 'f2a3b4c5-d6e7-4f8a-9b0c-1d2e3f4a5b6c';
const NEW_YEAR_RUN_ID = 'a3b4c5d6-e7f8-4a9b-8c0d-2e3f4a5b6c7d';
const OUT_OF_DATE = 'These results are out of date';
const FAILED_RUN_ID = 'c5d6e7f8-a9b0-4c1d-8e2f-4a5b6c7d8e9f';

const reportPath = (reportId: string) => `/v2/reports/${reportId}`;
const runsPath = (reportId: string) => `/v2/reports/${reportId}/runs`;

const reformPolicy = {
  id: V2_REFORM_POLICY_ID,
  country_id: 'us',
  tax_benefit_model_id: 'd0000000-0000-4000-8000-000000000001',
  created_at: '2026-10-20T10:00:00Z',
  updated_at: '2026-10-20T10:00:00Z',
  parameter_values: [
    {
      id: 'b0000000-0000-4000-8000-000000000001',
      parameter_id: 'c0000000-0000-4000-8000-000000000001',
      parameter_name: CTC_AMOUNT,
      value: 2500,
      start_date: '2026-01-01T00:00:00Z',
      end_date: null,
    },
  ],
};

const baseRoutes: Record<string, RouteHandler> = {
  [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () => jsonResponse(v2ItemEnvelope(reformPolicy)),
  '/v2/model-catalog/parameters': (url: URL) =>
    jsonResponse({
      status: 'ok',
      message: null,
      result: catalogParametersResult(url.searchParams.getAll('name')),
    }),
  [`/v2/shared-reports/${V2_ECONOMY_REPORT_ID}`]: () => jsonResponse(v2ErrorBody('Not found'), 404),
};

/** The report on the fixtures' versions, read when the page opens: out of date. */
const outOfDateReport = () => v2EconomyReport({ current_versions: { ...NEW_VERSIONS } });
const newRun = (overrides: Parameters<typeof v2EconomyRun>[0] = {}) =>
  v2EconomyRun({
    id: NEW_RUN_ID,
    ...NEW_VERSIONS,
    created_at: '2026-11-26T12:00:00Z',
    started_at: '2026-11-26T12:00:00Z',
    completed_at: '2026-11-26T12:00:00Z',
    ...overrides,
  });
const pendingNewReport = () =>
  v2EconomyReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'pending',
    result: null,
    run: newRun({ status: 'pending', completed_at: null }),
  });
const succeededNewReport = () =>
  v2EconomyReport({ current_versions: { ...NEW_VERSIONS }, run: newRun() });

const runList = (items: unknown[]) =>
  jsonResponse({
    status: 'ok',
    message: null,
    result: {
      report_id: V2_ECONOMY_REPORT_ID,
      kind: 'economy',
      items,
      current_versions: NEW_VERSIONS,
    },
  });

/**
 * A report's routes: its read (by run when `run_id` is sent, else the
 * page's first read), its run list, and its re-run.
 */
function reportRoutes(
  reportId: string,
  {
    firstRead,
    readByRun = {},
    runs = () => runList([]),
    rerun,
  }: {
    firstRead: () => unknown;
    readByRun?: Record<string, () => unknown>;
    runs?: () => Response;
    rerun?: () => unknown;
  }
): Record<string, RouteHandler> {
  return {
    [reportPath(reportId)]: (url) => {
      const runId = url.searchParams.get('run_id');
      const read = runId ? readByRun[runId] : firstRead;
      return read
        ? jsonResponse(v2ItemEnvelope(read()))
        : jsonResponse(v2ErrorBody('No such run'), 404);
    },
    [runsPath(reportId)]: (_url, request) =>
      request.method === 'POST'
        ? rerun
          ? jsonResponse(v2ItemEnvelope(rerun()), 201)
          : jsonResponse(v2ErrorBody('Not expected'), 500)
        : runs(),
  };
}

/** The POST requests the stub received, in order. */
const postRequests = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
  fetchStub.mock.calls
    .map(([input, init]) =>
      input instanceof Request
        ? input
        : new Request(new URL(String(input), 'http://localhost'), init)
    )
    .filter((request) => request.method === 'POST');

/** The API paths of the POST requests the stub received, in order. */
const posts = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
  postRequests(fetchStub).map((request) => publicApiPathOf(new URL(request.url)));

function renderPage(
  auth: AuthContextValue = makeAuthValue(),
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
) {
  const { unmount } = render(
    <QueryClientProvider client={queryClient}>
      <AuthTestProvider value={auth}>
        <LocationProvider value={{ pathname: `/us/report/${V2_ECONOMY_REPORT_ID}`, search: '' }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={V2_ECONOMY_REPORT_ID} />
          </NavigationProvider>
        </LocationProvider>
      </AuthTestProvider>
    </QueryClientProvider>
  );
  return { queryClient, unmount };
}

/** The keys of the queries a view is reading now, of one kind. */
const activeQueryKeys = (queryClient: QueryClient, kind: string) =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey: [kind], type: 'active' })
    .map((query) => query.queryKey);

describe('FlagshipReportPage re-runs on the API v2 routes', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    forgetComparisonReports();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a report calculated on an older version then its results show, marked out of date', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, { firstRead: outOfDateReport }),
    });

    // When
    renderPage();

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    expect(notice).toHaveTextContent(NEW_VERSIONS_TEXT);
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
    expect(posts(fetchStub)).toHaveLength(0);
  });

  test('when the reader re-runs it then the earlier results stay until the new run succeeds', async () => {
    // Given
    const user = userEvent.setup();
    let newRunRead = pendingNewReport;
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: outOfDateReport,
        readByRun: { [NEW_RUN_ID]: () => newRunRead() },
        rerun: pendingNewReport,
      }),
    });
    renderPage();
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });

    // When
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));

    // Then
    expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
    expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);

    // When
    newRunRead = succeededNewReport;

    // Then
    expect(
      await screen.findByText(
        `Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`,
        {},
        { timeout: 6000 }
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: OUT_OF_DATE })).not.toBeInTheDocument();
    expect(screen.queryByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).not.toBeInTheDocument();
  });

  test('given a re-run calculating then reading the report again keeps the earlier results', async () => {
    // Given
    const user = userEvent.setup();
    // As API v2 answers a read without a run: the reader's newest
    // requested run, which the re-run's request becomes.
    let rerunRecorded = false;
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: () => (rerunRecorded ? pendingNewReport() : outOfDateReport()),
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport, [NEW_RUN_ID]: pendingNewReport },
        rerun: () => {
          rerunRecorded = true;
          return pendingNewReport();
        },
      }),
    });
    const { queryClient } = renderPage();
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));
    await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`);

    // When
    await act(() => queryClient.invalidateQueries({ queryKey: ['v2-report'] }));

    // Then
    await waitFor(() =>
      expect(screen.getByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument()
    );
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.queryByText('Calculating the results for California')).not.toBeInTheDocument();
  });

  test('given the reader’s newest run failed then their newest succeeded run shows, with the failure and a re-run', async () => {
    // Given
    const user = userEvent.setup();
    const failedNewReport = () =>
      v2EconomyReport({
        current_versions: { ...NEW_VERSIONS },
        status: 'failed',
        result: null,
        run: newRun({ status: 'failed', error_message: 'The worker was lost.' }),
      });
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: failedNewReport,
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport, [NEW_RUN_ID]: pendingNewReport },
        runs: () =>
          runList([
            newRun({ status: 'failed', error_message: 'The worker was lost.' }),
            v2EconomyRun(),
          ]),
        rerun: pendingNewReport,
      }),
    });

    // When
    renderPage();

    // Then
    expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
    expect(vi.mocked(ReportCalculationError)).not.toHaveBeenCalled();
    const failure = screen.getByRole('alert');
    expect(failure).toHaveTextContent('The re-run failed');
    expect(failure).toHaveTextContent('The worker was lost.');
    expect(failure).toHaveTextContent('The results below are from the earlier run.');

    // When
    await user.click(within(failure).getByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() => expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]));
    expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
  });

  test('given the reader’s only run failed then the error page’s Try again re-runs the report', async () => {
    // Given
    const user = userEvent.setup();
    const failedRun = newRun({
      id: FAILED_RUN_ID,
      status: 'failed',
      error_message: 'The worker was lost.',
    });
    const failedOnlyReport = () =>
      v2EconomyReport({
        current_versions: { ...NEW_VERSIONS },
        status: 'failed',
        result: null,
        run: failedRun,
      });
    let newRunRead = pendingNewReport;
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: failedOnlyReport,
        readByRun: { [FAILED_RUN_ID]: failedOnlyReport, [NEW_RUN_ID]: () => newRunRead() },
        runs: () => runList([failedRun]),
        rerun: pendingNewReport,
      }),
    });
    renderPage();

    // When
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() => expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]));
    expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();

    // When
    newRunRead = succeededNewReport;

    // Then
    expect(
      await screen.findByText(
        `Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`,
        {},
        { timeout: 6000 }
      )
    ).toBeInTheDocument();
  });

  test('given a re-run that switched then the page opened again shows the new run', async () => {
    // Given
    const user = userEvent.setup();
    let rerunRecorded = false;
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: () => (rerunRecorded ? succeededNewReport() : outOfDateReport()),
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport, [NEW_RUN_ID]: succeededNewReport },
        runs: () => runList(rerunRecorded ? [newRun(), v2EconomyRun()] : [v2EconomyRun()]),
        rerun: () => {
          rerunRecorded = true;
          return succeededNewReport();
        },
      }),
    });
    const { queryClient, unmount } = renderPage();
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));
    await screen.findByText(`Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`);

    // When
    unmount();
    renderPage(makeAuthValue(), queryClient);

    // Then
    expect(
      await screen.findByText(`Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`)
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: OUT_OF_DATE })).not.toBeInTheDocument();
  });

  test('given the reader’s newest run still calculating then their earlier results show while it is followed', async () => {
    // Given
    let newRunRead = pendingNewReport;
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: () => newRunRead(),
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport, [NEW_RUN_ID]: () => newRunRead() },
        runs: () => runList([newRun({ status: 'pending', completed_at: null }), v2EconomyRun()]),
      }),
    });

    // When
    renderPage();

    // Then
    expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
    expect(screen.getByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();

    // When
    newRunRead = succeededNewReport;

    // Then
    expect(
      await screen.findByText(
        `Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`,
        {},
        { timeout: 6000 }
      )
    ).toBeInTheDocument();
  });

  test('given the reader’s newest run still calculating and then failing then the earlier results stay, with the failure', async () => {
    // Given
    let newRunRead = pendingNewReport;
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: () => newRunRead(),
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport, [NEW_RUN_ID]: () => newRunRead() },
        runs: () => runList([newRun({ status: 'pending', completed_at: null }), v2EconomyRun()]),
      }),
    });
    renderPage();
    await screen.findByText(OLD_LINE);

    // When
    newRunRead = () =>
      v2EconomyReport({
        current_versions: { ...NEW_VERSIONS },
        status: 'failed',
        result: null,
        run: newRun({ status: 'failed', error_message: 'The worker was lost.' }),
      });

    // Then
    const failure = await screen.findByRole('alert', {}, { timeout: 6000 });
    expect(failure).toHaveTextContent('The worker was lost.');
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
  });

  test('given someone else’s run succeeded after the reader’s failed one then the reader’s earlier run shows', async () => {
    // Given
    const othersRunId = 'b4c5d6e7-f8a9-4b0c-9d1e-3f4a5b6c7d8e';
    const failedNewReport = () =>
      v2EconomyReport({
        current_versions: { ...NEW_VERSIONS },
        status: 'failed',
        result: null,
        run: newRun({ status: 'failed', error_message: 'The worker was lost.' }),
      });
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: failedNewReport,
        readByRun: {
          [V2_REPORT_RUN_ID]: outOfDateReport,
          [othersRunId]: () =>
            v2EconomyReport({
              current_versions: { ...NEW_VERSIONS },
              run: newRun({ id: othersRunId, created_at: '2026-11-27T12:00:00Z' }),
            }),
        },
        runs: () =>
          runList([
            newRun({ id: othersRunId, created_at: '2026-11-27T12:00:00Z' }),
            newRun({ status: 'failed', error_message: 'The worker was lost.' }),
            v2EconomyRun(),
          ]),
      }),
    });

    // When
    renderPage();

    // Then
    expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The results below are from the earlier run.'
    );
  });

  test('given a newer result someone else calculated then it is offered, and showing it joins that run', async () => {
    // Given
    const user = userEvent.setup();
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: outOfDateReport,
        readByRun: { [NEW_RUN_ID]: succeededNewReport },
        runs: () => runList([newRun(), v2EconomyRun()]),
        rerun: succeededNewReport,
      }),
    });
    renderPage();
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await waitFor(() =>
      expect(notice).toHaveTextContent(`Results on ${NEW_VERSIONS_TEXT} are ready.`)
    );

    // When
    await user.click(within(notice).getByRole('button', { name: 'Show the updated results' }));

    // Then
    expect(
      await screen.findByText(`Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`)
    ).toBeInTheDocument();
    expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
  });

  test('given a budget window with another year opened then one re-run runs every report shown', async () => {
    // Given
    const user = userEvent.setup();
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      budgetWindowReportId: V2_BUDGET_WINDOW_REPORT_ID,
      title: 'CTC to $2,500',
      sourceNote: null,
      provisions: [
        { path: CTC_AMOUNT, breadcrumb: 'CTC', unit: null, baselineValue: 2000, value: 2500 },
      ],
      year: '2026',
      reformId: null,
      budgetWindowYears: 3,
    });
    localStorage.setItem(
      `pe-flagship-v2-report-years-${V2_ECONOMY_REPORT_ID}`,
      JSON.stringify({ '2027': V2_SECOND_YEAR_REPORT_ID })
    );
    const yearReport = (runId: string) =>
      v2EconomyReport({
        id: V2_SECOND_YEAR_REPORT_ID,
        year: 2027,
        current_versions: { ...NEW_VERSIONS },
        run: runId === NEW_YEAR_RUN_ID ? newRun({ id: NEW_YEAR_RUN_ID }) : v2EconomyRun(),
      });
    const windowReport = (runId: string) => ({
      ...v2FinishedBudgetWindowReport(),
      current_versions: { ...NEW_VERSIONS },
      run:
        runId === NEW_WINDOW_RUN_ID
          ? v2BudgetWindowRun({ id: NEW_WINDOW_RUN_ID, status: 'succeeded', ...NEW_VERSIONS })
          : v2BudgetWindowRun({ status: 'succeeded' }),
    });
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: outOfDateReport,
        readByRun: { [NEW_RUN_ID]: succeededNewReport },
        rerun: succeededNewReport,
      }),
      ...reportRoutes(V2_BUDGET_WINDOW_REPORT_ID, {
        firstRead: () => windowReport(V2_BUDGET_WINDOW_RUN_ID),
        readByRun: { [NEW_WINDOW_RUN_ID]: () => windowReport(NEW_WINDOW_RUN_ID) },
        rerun: () => windowReport(NEW_WINDOW_RUN_ID),
      }),
      ...reportRoutes(V2_SECOND_YEAR_REPORT_ID, {
        firstRead: () => yearReport(V2_REPORT_RUN_ID),
        readByRun: { [NEW_YEAR_RUN_ID]: () => yearReport(NEW_YEAR_RUN_ID) },
        rerun: () => yearReport(NEW_YEAR_RUN_ID),
      }),
    });
    // With sign-in off, the page reads this browser's own record, which keeps the window.
    const { queryClient } = renderPage(makeAuthValue({ status: 'disabled' }));
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await waitFor(() =>
      expect(requestsTo(fetchStub, reportPath(V2_SECOND_YEAR_REPORT_ID)).length).toBeGreaterThan(0)
    );

    // When
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));

    // Then
    await waitFor(() =>
      expect([...posts(fetchStub)].sort()).toEqual(
        [
          runsPath(V2_ECONOMY_REPORT_ID),
          runsPath(V2_BUDGET_WINDOW_REPORT_ID),
          runsPath(V2_SECOND_YEAR_REPORT_ID),
        ].sort()
      )
    );
    expect(
      await screen.findByText(`Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`)
    ).toBeInTheDocument();
    // Every read of the window and of 2027, the page's own and its views', is by the new runs.
    await waitFor(() => {
      const windowKeys = activeQueryKeys(queryClient, 'v2-budget-window');
      const yearKeys = activeQueryKeys(queryClient, 'v2-report-year');
      expect(windowKeys.length).toBeGreaterThan(0);
      expect(yearKeys.length).toBeGreaterThan(0);
      expect(windowKeys.map((key) => key[key.length - 1])).toEqual(
        windowKeys.map(() => NEW_WINDOW_RUN_ID)
      );
      expect(yearKeys.map((key) => key[key.length - 1])).toEqual(
        yearKeys.map(() => NEW_YEAR_RUN_ID)
      );
    });
  });

  test('given a budget window re-run where one year’s new run fails then every view keeps its earlier run', async () => {
    // Given
    const user = userEvent.setup();
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      budgetWindowReportId: V2_BUDGET_WINDOW_REPORT_ID,
      title: 'CTC to $2,500',
      sourceNote: null,
      provisions: [
        { path: CTC_AMOUNT, breadcrumb: 'CTC', unit: null, baselineValue: 2000, value: 2500 },
      ],
      year: '2026',
      reformId: null,
      budgetWindowYears: 3,
    });
    localStorage.setItem(
      `pe-flagship-v2-report-years-${V2_ECONOMY_REPORT_ID}`,
      JSON.stringify({ '2027': V2_SECOND_YEAR_REPORT_ID })
    );
    const yearReport = (runId: string) =>
      v2EconomyReport({
        id: V2_SECOND_YEAR_REPORT_ID,
        year: 2027,
        current_versions: { ...NEW_VERSIONS },
        run: runId === NEW_YEAR_RUN_ID ? newRun({ id: NEW_YEAR_RUN_ID }) : v2EconomyRun(),
      });
    const failedYearReport = () =>
      v2EconomyReport({
        id: V2_SECOND_YEAR_REPORT_ID,
        year: 2027,
        current_versions: { ...NEW_VERSIONS },
        status: 'failed',
        result: null,
        run: newRun({
          id: NEW_YEAR_RUN_ID,
          status: 'failed',
          error_message: 'The worker was lost.',
        }),
      });
    const windowReport = (runId: string) => ({
      ...v2FinishedBudgetWindowReport(),
      current_versions: { ...NEW_VERSIONS },
      run:
        runId === NEW_WINDOW_RUN_ID
          ? v2BudgetWindowRun({ id: NEW_WINDOW_RUN_ID, status: 'succeeded', ...NEW_VERSIONS })
          : v2BudgetWindowRun({ status: 'succeeded' }),
    });
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: outOfDateReport,
        readByRun: { [NEW_RUN_ID]: succeededNewReport },
        rerun: succeededNewReport,
      }),
      ...reportRoutes(V2_BUDGET_WINDOW_REPORT_ID, {
        firstRead: () => windowReport(V2_BUDGET_WINDOW_RUN_ID),
        readByRun: { [NEW_WINDOW_RUN_ID]: () => windowReport(NEW_WINDOW_RUN_ID) },
        rerun: () => windowReport(NEW_WINDOW_RUN_ID),
      }),
      ...reportRoutes(V2_SECOND_YEAR_REPORT_ID, {
        firstRead: () => yearReport(V2_REPORT_RUN_ID),
        readByRun: { [NEW_YEAR_RUN_ID]: failedYearReport },
        rerun: () => ({
          ...yearReport(NEW_YEAR_RUN_ID),
          status: 'pending',
          result: null,
          run: newRun({ id: NEW_YEAR_RUN_ID, status: 'pending', completed_at: null }),
        }),
      }),
    });
    // With sign-in off, the page reads this browser's own record, which keeps the window.
    const { queryClient } = renderPage(makeAuthValue({ status: 'disabled' }));
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await waitFor(() =>
      expect(requestsTo(fetchStub, reportPath(V2_SECOND_YEAR_REPORT_ID)).length).toBeGreaterThan(0)
    );

    // When
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));

    // Then
    await waitFor(() =>
      expect([...posts(fetchStub)].sort()).toEqual(
        [
          runsPath(V2_ECONOMY_REPORT_ID),
          runsPath(V2_BUDGET_WINDOW_REPORT_ID),
          runsPath(V2_SECOND_YEAR_REPORT_ID),
        ].sort()
      )
    );
    expect(await screen.findByRole('alert', {}, { timeout: 6000 })).toHaveTextContent(
      'The worker was lost.'
    );
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
    const runIds = [NEW_RUN_ID, NEW_WINDOW_RUN_ID, NEW_YEAR_RUN_ID];
    const keysOnNewRuns = ['v2-report', 'v2-budget-window', 'v2-report-year']
      .flatMap((kind) => activeQueryKeys(queryClient, kind))
      .filter((key) => runIds.includes(String(key[key.length - 1])));
    expect(keysOnNewRuns).toEqual([]);
  });

  test("given someone else's newer run beside the reader's own then the reader's run shows, the newer one offered", async () => {
    // Given
    const answeredAsReader = (request: Request) =>
      request.headers.get(UNAUTHENTICATED_USER_HEADER) === getBrowserUserId();
    stubPublicApiFetch({
      ...baseRoutes,
      // API v2 answers the reader's newest recorded run to the reader, and
      // its newest succeeded run to a request that names nobody.
      [reportPath(V2_ECONOMY_REPORT_ID)]: (_url, request) =>
        jsonResponse(
          v2ItemEnvelope(answeredAsReader(request) ? outOfDateReport() : succeededNewReport())
        ),
      [runsPath(V2_ECONOMY_REPORT_ID)]: () => runList([newRun(), v2EconomyRun()]),
    });

    // When
    renderPage();

    // Then
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await waitFor(() =>
      expect(notice).toHaveTextContent(`Results on ${NEW_VERSIONS_TEXT} are ready.`)
    );
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
  });

  test('given an admin reader and a run on the current versions then a forced recalculation is offered', async () => {
    // Given
    const user = userEvent.setup();
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      '/v2/me': () =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: { item: { ...mockMeItem, user_type: 'admin' } },
        }),
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: () => v2EconomyReport(),
        rerun: () => v2EconomyReport(),
      }),
    });
    renderPage(signedInAuthValue());

    // When
    await user.click(
      await screen.findByRole('button', { name: 'Recalculate on the same version' })
    );

    // Then
    expect(screen.queryByRole('region', { name: OUT_OF_DATE })).not.toBeInTheDocument();
    await waitFor(() => expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]));
    const [forced] = postRequests(fetchStub);
    expect(await forced.clone().json()).toEqual({ force: true, include_cliffs: false });
  });

  test('given a reader who is not an admin and a run on the current versions then nothing is offered', async () => {
    // Given
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, { firstRead: () => v2EconomyReport() }),
    });

    // When
    renderPage();

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Calculated with PolicyEngine.py 4.18.11, policyengine-us 1.420.0 on October 29, 2026'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: OUT_OF_DATE })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Recalculate on the same version' })
    ).not.toBeInTheDocument();
  });
});
