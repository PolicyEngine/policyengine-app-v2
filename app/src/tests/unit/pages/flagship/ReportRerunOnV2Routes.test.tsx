import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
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
  V2_CREATED_AT,
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2BudgetWindowYear,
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
    /** Each run's read; one may answer later, as a promise. */
    readByRun?: Record<string, () => unknown>;
    runs?: () => Response;
    /** The re-run's answer (a report, or a Response for an error); it may answer later. */
    rerun?: () => unknown;
  }
): Record<string, RouteHandler> {
  return {
    [reportPath(reportId)]: async (url) => {
      const runId = url.searchParams.get('run_id');
      const read = runId ? readByRun[runId] : firstRead;
      return read
        ? jsonResponse(v2ItemEnvelope(await read()))
        : jsonResponse(v2ErrorBody('No such run'), 404);
    },
    [runsPath(reportId)]: async (_url, request) => {
      if (request.method !== 'POST') {
        return runs();
      }
      if (!rerun) {
        return jsonResponse(v2ErrorBody('Not expected'), 500);
      }
      const answer = await rerun();
      return answer instanceof Response ? answer : jsonResponse(v2ItemEnvelope(answer), 201);
    },
  };
}

/** A finished window's result: each year's budget figures and their totals. */
const windowResult = () => v2FinishedBudgetWindowReport().result;
/** The budget window the page shows, on the fixtures' versions: out of date. */
const outOfDateWindow = () =>
  v2BudgetWindowReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'succeeded',
    result: windowResult(),
    run: v2BudgetWindowRun({
      status: 'succeeded',
      completed_at: V2_CREATED_AT,
      years: [2026, 2027, 2028].map((windowYear) => v2BudgetWindowYear(windowYear)),
    }),
  });
const OLD_WINDOW_LINE =
  'Calculated with PolicyEngine.py 4.18.11, policyengine-us 1.420.0 on October 29, 2026';
const newWindowRun = (overrides: Parameters<typeof v2BudgetWindowRun>[0] = {}) =>
  v2BudgetWindowRun({
    id: NEW_WINDOW_RUN_ID,
    status: 'succeeded',
    ...NEW_VERSIONS,
    created_at: '2026-11-26T12:00:00Z',
    started_at: '2026-11-26T12:00:00Z',
    completed_at: '2026-11-26T12:00:00Z',
    years: [2026, 2027, 2028].map((windowYear) =>
      v2BudgetWindowYear(windowYear, { ...NEW_VERSIONS })
    ),
    ...overrides,
  });
const newWindow = () =>
  v2BudgetWindowReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'succeeded',
    result: windowResult(),
    run: newWindowRun(),
  });
const pendingNewWindow = () =>
  v2BudgetWindowReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'pending',
    run: newWindowRun({
      status: 'pending',
      completed_at: null,
      years: [2026, 2027, 2028].map((windowYear) =>
        v2BudgetWindowYear(windowYear, {
          ...NEW_VERSIONS,
          status: 'pending',
          started_at: null,
          completed_at: null,
        })
      ),
    }),
  });
const failedNewWindow = () =>
  v2BudgetWindowReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'failed',
    run: newWindowRun({
      status: 'failed',
      error_message: 'A year failed',
      years: [2026, 2027, 2028].map((windowYear) =>
        v2BudgetWindowYear(windowYear, {
          ...NEW_VERSIONS,
          status: 'failed',
          error_message: 'A year failed',
        })
      ),
    }),
  });

/**
 * A budget window's routes, as the page's own report: the window read by
 * run (`run_id`, else the first read), each year read with `year` as an
 * economy report under the window's ID, the window's run list, and its
 * re-run.
 */
function windowRoutes({
  firstRead,
  readByRun,
  rerun,
  runs = [],
  holdYearReadsAt,
  holdRunList,
}: {
  firstRead: () => ReturnType<typeof v2BudgetWindowReport>;
  readByRun: Record<string, () => ReturnType<typeof v2BudgetWindowReport>>;
  rerun: () => ReturnType<typeof v2BudgetWindowReport>;
  /** The window's runs, newest first, as its run list answers them. */
  runs?: unknown[];
  /** Year reads at this run wait until the hold is released. */
  holdYearReadsAt?: { runId: string; hold: HeldAnswer };
  /** The run list waits until this hold is released. */
  holdRunList?: HeldAnswer;
}): Record<string, RouteHandler> {
  return {
    [`/v2/shared-reports/${V2_BUDGET_WINDOW_REPORT_ID}`]: () =>
      jsonResponse(v2ErrorBody('Not found'), 404),
    [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: async (url) => {
      const runId = url.searchParams.get('run_id');
      const year = url.searchParams.get('year');
      if (year && holdYearReadsAt && runId === holdYearReadsAt.runId) {
        await holdYearReadsAt.hold.released;
      }
      if (year) {
        const versions = runId === NEW_WINDOW_RUN_ID ? NEW_VERSIONS : {};
        return jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              id: V2_BUDGET_WINDOW_REPORT_ID,
              year: Number(year),
              current_versions: { ...NEW_VERSIONS },
              run: v2EconomyRun({ ...versions }),
            })
          )
        );
      }
      const read = runId ? readByRun[runId] : firstRead;
      return read
        ? jsonResponse(v2ItemEnvelope(read()))
        : jsonResponse(v2ErrorBody('No such run'), 404);
    },
    [runsPath(V2_BUDGET_WINDOW_REPORT_ID)]: async (_url, request) => {
      if (request.method === 'POST') {
        return jsonResponse(v2ItemEnvelope(rerun()), 201);
      }
      if (holdRunList) {
        await holdRunList.released;
      }
      return jsonResponse({
        status: 'ok',
        message: null,
        result: {
          report_id: V2_BUDGET_WINDOW_REPORT_ID,
          kind: 'budget_window',
          items: runs,
          current_versions: NEW_VERSIONS,
        },
      });
    },
  };
}

/** An answer the test holds back until it releases it. */
interface HeldAnswer {
  released: Promise<void>;
  release: () => void;
}

function holdAnswer(): HeldAnswer {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { released, release };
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
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  link: string = V2_ECONOMY_REPORT_ID,
  search = ''
) {
  const { unmount } = render(
    <QueryClientProvider client={queryClient}>
      <AuthTestProvider value={auth}>
        <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={link} />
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

  test("given a budget window's report then one re-run runs the window alone, and its years are read at the new run", async () => {
    // Given
    const user = userEvent.setup();
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      ...windowRoutes({
        firstRead: outOfDateWindow,
        readByRun: { [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow, [NEW_WINDOW_RUN_ID]: newWindow },
        rerun: newWindow,
      }),
    });
    const { queryClient } = renderPage(makeAuthValue(), undefined, V2_BUDGET_WINDOW_REPORT_ID);
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });

    // When
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));

    // Then
    expect(
      await screen.findByText(`Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`)
    ).toBeInTheDocument();
    expect(posts(fetchStub)).toEqual([runsPath(V2_BUDGET_WINDOW_REPORT_ID)]);
    const yearRunIds = requestsTo(fetchStub, reportPath(V2_BUDGET_WINDOW_REPORT_ID))
      .filter((url) => url.searchParams.has('year'))
      .map((url) => url.searchParams.get('run_id'));
    expect(yearRunIds).toContain(NEW_WINDOW_RUN_ID);
    expect(screen.queryByText('Calculating the results for California')).not.toBeInTheDocument();
    // Every read of the window and its years, the page's own and its views', is at the new run.
    await waitFor(() => {
      const windowReads = activeQueryKeys(queryClient, 'v2-report').filter((key) =>
        key.includes(V2_BUDGET_WINDOW_REPORT_ID)
      );
      const yearReads = activeQueryKeys(queryClient, 'v2-report-window-year');
      expect(windowReads.length).toBeGreaterThan(0);
      expect(yearReads.length).toBeGreaterThan(0);
      expect(windowReads.every((key) => key.includes(NEW_WINDOW_RUN_ID))).toBe(true);
      expect(yearReads.every((key) => key.includes(NEW_WINDOW_RUN_ID))).toBe(true);
    });
  });

  test("given a budget window's re-run that fails then its earlier years stay, with the failure", async () => {
    // Given
    const user = userEvent.setup();
    let newWindowRead = pendingNewWindow;
    stubPublicApiFetch({
      ...baseRoutes,
      ...windowRoutes({
        firstRead: outOfDateWindow,
        readByRun: {
          [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow,
          [NEW_WINDOW_RUN_ID]: () => newWindowRead(),
        },
        rerun: pendingNewWindow,
      }),
    });
    renderPage(makeAuthValue(), undefined, V2_BUDGET_WINDOW_REPORT_ID);
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));
    await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`);

    // When
    newWindowRead = failedNewWindow;

    // Then
    const failure = await screen.findByRole('alert', {}, { timeout: 6000 });
    expect(failure).toHaveTextContent('A year failed');
    expect(screen.getByText(OLD_WINDOW_LINE)).toBeInTheDocument();
  });

  test("given a budget window's re-run succeeded then its progress stays until its years are read at the new run", async () => {
    // Given
    const user = userEvent.setup();
    const yearReadsAtNewRun = holdAnswer();
    stubPublicApiFetch({
      ...baseRoutes,
      ...windowRoutes({
        firstRead: outOfDateWindow,
        readByRun: { [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow, [NEW_WINDOW_RUN_ID]: newWindow },
        rerun: newWindow,
        holdYearReadsAt: { runId: NEW_WINDOW_RUN_ID, hold: yearReadsAtNewRun },
      }),
    });
    renderPage(makeAuthValue(), undefined, V2_BUDGET_WINDOW_REPORT_ID);
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });

    // When
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Then: the new run succeeded, but its years are still being read
    expect(screen.getByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Re-run on the new version' })
    ).not.toBeInTheDocument();

    // When
    yearReadsAtNewRun.release();

    // Then
    expect(
      await screen.findByText(`Calculated with ${NEW_VERSIONS_TEXT} on November 26, 2026`)
    ).toBeInTheDocument();
  });

  test('given a budget window whose newest run is unfinished then the page shows it is loading until it has chosen the earlier run', async () => {
    // Given
    const runList = holdAnswer();
    const unfinishedWindow = () =>
      v2BudgetWindowReport({
        current_versions: { ...NEW_VERSIONS },
        status: 'running',
        run: newWindowRun({
          status: 'running',
          completed_at: null,
          years: [
            v2BudgetWindowYear(2026, { ...NEW_VERSIONS }),
            v2BudgetWindowYear(2027, { ...NEW_VERSIONS, status: 'running', completed_at: null }),
            v2BudgetWindowYear(2028, {
              ...NEW_VERSIONS,
              status: 'pending',
              started_at: null,
              completed_at: null,
            }),
          ],
        }),
      });
    stubPublicApiFetch({
      ...baseRoutes,
      ...windowRoutes({
        firstRead: unfinishedWindow,
        readByRun: {
          [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow,
          [NEW_WINDOW_RUN_ID]: unfinishedWindow,
        },
        rerun: newWindow,
        runs: [unfinishedWindow().run, outOfDateWindow().run],
        holdRunList: runList,
      }),
    });

    // When
    renderPage(makeAuthValue(), undefined, V2_BUDGET_WINDOW_REPORT_ID);
    await new Promise((resolve) => setTimeout(resolve, 200));

    // Then: nothing of the unfinished run shows while the page chooses
    expect(screen.queryByText(/^Calculated with PolicyEngine.py 4.20.0/)).not.toBeInTheDocument();

    // When
    runList.release();

    // Then
    expect(await screen.findByText(OLD_WINDOW_LINE)).toBeInTheDocument();
    expect(screen.getByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
  });

  test('given a re-run still calculating then the page opened again shows its progress and switches when it succeeds', async () => {
    // Given
    const user = userEvent.setup();
    let newRunRead = pendingNewReport;
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: outOfDateReport,
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport, [NEW_RUN_ID]: () => newRunRead() },
        rerun: pendingNewReport,
      }),
    });
    const { queryClient, unmount } = renderPage();
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));
    await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`);

    // When
    unmount();
    renderPage(makeAuthValue(), queryClient);

    // Then
    expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();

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

  test('given the reader’s newest run failed then the page opened again still says so', async () => {
    // Given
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
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport },
        runs: () =>
          runList([
            newRun({ status: 'failed', error_message: 'The worker was lost.' }),
            v2EconomyRun(),
          ]),
      }),
    });
    const { queryClient, unmount } = renderPage();
    await screen.findByText(OLD_LINE);
    expect(screen.getByRole('alert')).toHaveTextContent('The worker was lost.');

    // When
    unmount();
    renderPage(makeAuthValue(), queryClient);

    // Then
    expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('The worker was lost.');
  });

  test('given the page has just chosen an earlier run then it shows loading, not the newest run’s progress, while it reads it', async () => {
    // Given
    const earlierRunRead = holdAnswer();
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: pendingNewReport,
        readByRun: {
          [V2_REPORT_RUN_ID]: async () => {
            await earlierRunRead.released;
            return outOfDateReport();
          },
          [NEW_RUN_ID]: pendingNewReport,
        },
        runs: () => runList([newRun({ status: 'pending', completed_at: null }), v2EconomyRun()]),
      }),
    });

    // When
    renderPage();
    await new Promise((resolve) => setTimeout(resolve, 200));

    // Then
    expect(screen.queryByText('Calculating the results for California')).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading report' })).toBeInTheDocument();

    // When
    earlierRunRead.release();

    // Then
    expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
    expect(screen.getByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
  });

  test('given the reader leaves while the re-run request is answered then the page opened again follows it', async () => {
    // Given
    const user = userEvent.setup();
    const rerunAnswer = holdAnswer();
    let newRunRead = pendingNewReport;
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: outOfDateReport,
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport, [NEW_RUN_ID]: () => newRunRead() },
        rerun: async () => {
          await rerunAnswer.released;
          return pendingNewReport();
        },
      }),
    });
    const { queryClient, unmount } = renderPage();
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));

    // When
    unmount();
    rerunAnswer.release();
    await new Promise((resolve) => setTimeout(resolve, 50));
    renderPage(makeAuthValue(), queryClient);

    // Then
    expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();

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

  test('given a failed later year tried again then it shows as calculating while the window runs again', async () => {
    // Given
    const user = userEvent.setup();
    const windowWithFailedYear = () =>
      v2BudgetWindowReport({
        current_versions: { ...NEW_VERSIONS },
        status: 'failed',
        result: windowResult(),
        run: v2BudgetWindowRun({
          status: 'failed',
          error_message: 'A year failed',
          completed_at: V2_CREATED_AT,
          years: [
            v2BudgetWindowYear(2026),
            v2BudgetWindowYear(2027, { status: 'failed', error_message: 'A year failed' }),
            v2BudgetWindowYear(2028, { status: 'failed', error_message: null }),
          ],
        }),
      });
    stubPublicApiFetch({
      ...baseRoutes,
      ...windowRoutes({
        firstRead: windowWithFailedYear,
        readByRun: {
          [V2_BUDGET_WINDOW_RUN_ID]: windowWithFailedYear,
          [NEW_WINDOW_RUN_ID]: pendingNewWindow,
        },
        rerun: pendingNewWindow,
      }),
    });
    renderPage(makeAuthValue(), undefined, V2_BUDGET_WINDOW_REPORT_ID, '?tab=economy');
    await user.click(await screen.findByRole('tab', { name: /^2027,/ }));
    expect(await screen.findByText('Could not calculate 2027')).toBeInTheDocument();

    // When
    await user.click(screen.getAllByRole('button', { name: 'Try again' })[0]);

    // Then
    expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
    expect(screen.queryByText('Could not calculate 2027')).not.toBeInTheDocument();
    expect(screen.getByText('Calculating 2027')).toBeInTheDocument();
  });

  test('given a budget window reading the first year of the run it has just chosen then it shows loading, not the followed run’s progress', async () => {
    // Given
    const runList = holdAnswer();
    const earlierFirstYear = holdAnswer();
    const unfinishedWindow = () =>
      v2BudgetWindowReport({
        current_versions: { ...NEW_VERSIONS },
        status: 'running',
        run: newWindowRun({
          status: 'running',
          completed_at: null,
          years: [
            v2BudgetWindowYear(2026, { ...NEW_VERSIONS }),
            v2BudgetWindowYear(2027, { ...NEW_VERSIONS, status: 'running', completed_at: null }),
            v2BudgetWindowYear(2028, {
              ...NEW_VERSIONS,
              status: 'pending',
              started_at: null,
              completed_at: null,
            }),
          ],
        }),
      });
    stubPublicApiFetch({
      ...baseRoutes,
      ...windowRoutes({
        firstRead: unfinishedWindow,
        readByRun: {
          [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow,
          [NEW_WINDOW_RUN_ID]: unfinishedWindow,
        },
        rerun: newWindow,
        runs: [unfinishedWindow().run, outOfDateWindow().run],
        holdRunList: runList,
        holdYearReadsAt: { runId: V2_BUDGET_WINDOW_RUN_ID, hold: earlierFirstYear },
      }),
    });
    renderPage(makeAuthValue(), undefined, V2_BUDGET_WINDOW_REPORT_ID);

    // When: the page chooses the earlier run, whose first year is still being read
    runList.release();
    await new Promise((resolve) => setTimeout(resolve, 200));

    // Then
    expect(screen.queryByText('Calculating the results for California')).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading report' })).toBeInTheDocument();

    // When
    earlierFirstYear.release();

    // Then
    expect(await screen.findByText(OLD_WINDOW_LINE)).toBeInTheDocument();
  });

  test('given an admin’s refused recalculation then the page opened again tries it again forced', async () => {
    // Given
    const user = userEvent.setup();
    let rerunAnswers = 0;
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
        readByRun: { [V2_REPORT_RUN_ID]: () => v2EconomyReport() },
        rerun: () => {
          rerunAnswers += 1;
          return jsonResponse(v2ErrorBody('The simulation service is unavailable.'), 503);
        },
      }),
    });
    const { queryClient, unmount } = renderPage(signedInAuthValue());
    await user.click(
      await screen.findByRole('button', { name: 'Recalculate on the same version' })
    );
    await screen.findByText(/The simulation service is unavailable./);

    // When
    unmount();
    renderPage(signedInAuthValue(), queryClient);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() => expect(rerunAnswers).toBe(2));
    const bodies = await Promise.all(
      postRequests(fetchStub).map((request) => request.clone().json())
    );
    expect(bodies).toEqual([
      { force: true, include_cliffs: false },
      { force: true, include_cliffs: false },
    ]);
  });

  test('given the page opened again before the re-run request is answered then it follows the re-run once answered', async () => {
    // Given
    const user = userEvent.setup();
    const rerunAnswer = holdAnswer();
    stubPublicApiFetch({
      ...baseRoutes,
      ...reportRoutes(V2_ECONOMY_REPORT_ID, {
        firstRead: outOfDateReport,
        readByRun: { [V2_REPORT_RUN_ID]: outOfDateReport, [NEW_RUN_ID]: pendingNewReport },
        rerun: async () => {
          await rerunAnswer.released;
          return pendingNewReport();
        },
      }),
    });
    const { queryClient, unmount } = renderPage();
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));

    // When
    unmount();
    renderPage(makeAuthValue(), queryClient);
    await screen.findByText(OLD_LINE);
    rerunAnswer.release();

    // Then
    expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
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
