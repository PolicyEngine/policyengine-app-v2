import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { NOT_RUN_MESSAGE } from '@/api/v2Reports';
import ReportCalculationError from '@/components/flagship/report/ReportCalculationError';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { v2ReportRunsQueryKey } from '@/hooks/useV2ReportRuns';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { PUBLIC_API_ROUTE_PREFIX } from '@/libs/publicApiRoute/allowList';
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
  V2_OTHER_REPORT_RUN_ID,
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
import {
  LINKED_HOUSEHOLD_RERUN_ID,
  REPORT_HOUSEHOLD_LINK_ID,
  reportHouseholdLinkItem,
  reportHouseholdRoutes,
  reportHouseholdsPath,
} from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import {
  rerunHouseholdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  mockMeItem,
  pageResponse,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';
import { ANY_VERSION_NOTICE } from '@/tests/fixtures/pages/flagship/reportAutomaticRerunMocks';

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
/** The cover's details of the stored run, after its place and year. */
const OLD_LINE = 'policyengine.py v. 4.18.11 · Calculated Oct. 29, 2026';
/** The cover's details of the new run. */
const NEW_LINE = 'policyengine.py v. 4.20.0 · Calculated Nov. 26, 2026';
const NEW_RUN_ID = 'e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b';
/** The `?tab=` value of the Run history tab. */
const RUN_HISTORY_TAB = 'runs';
const NEW_WINDOW_RUN_ID = 'f2a3b4c5-d6e7-4f8a-9b0c-1d2e3f4a5b6c';
const OUT_OF_DATE = `A newer model version, policyengine.py v. ${NEW_VERSIONS.policyengine_version}, is available`;
const RERUN_BUTTON = 'Refresh results';
const FAILED_RUN_ID = 'c5d6e7f8-a9b0-4c1d-8e2f-4a5b6c7d8e9f';
/** How long a followed run's reads take to see a change: they repeat every 3 seconds. */
const FOLLOW_TIMEOUT = { timeout: 6000 };

/** The saved report (a `/v2/user-reports` row) of the economy report, which its link names. */
const ROW_ID = ASSOCIATION_IDS.REPORT;
/** The saved report of the budget window. */
const WINDOW_ROW_ID = '77777777-7777-4777-8777-777777777777';

const reportPath = (reportId: string) => `/v2/reports/${reportId}`;
const runsPath = (reportId: string) => `/v2/reports/${reportId}/runs`;
const sharedReportPath = (rowId: string) => `/v2/shared-reports/${rowId}`;
const SAVED_REPORTS_PATH = '/v2/user-reports';
const savedReportPath = (rowId: string) => `${SAVED_REPORTS_PATH}/${rowId}`;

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

const adminMe = () =>
  jsonResponse({
    status: 'ok',
    message: null,
    result: { item: { ...mockMeItem, user_type: 'admin' } },
  });

const baseRoutes: Record<string, RouteHandler> = {
  [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () => jsonResponse(v2ItemEnvelope(reformPolicy)),
  '/v2/model-catalog/parameters': (url: URL) =>
    jsonResponse({
      status: 'ok',
      message: null,
      result: catalogParametersResult(url.searchParams.getAll('name')),
    }),
};

/** The report on the fixtures' versions, its saved report's current run: out of date. */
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
const failedNewReport = () =>
  v2EconomyReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'failed',
    result: null,
    run: newRun({ status: 'failed', error_message: 'The worker was lost.' }),
  });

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
 * A saved report's routes: its shared read, and its owner's read and
 * update, which stores the current run it is sent. A reader who isn't its
 * owner gets no owner's read (`owner: false`).
 */
function savedReportRoutes({
  rowId,
  reportId,
  currentRunId,
  owner = true,
  failUpdates = 0,
  failReads = 0,
  failReadsAfter,
  holdUpdates,
}: {
  rowId: string;
  reportId: string;
  currentRunId: string | null;
  owner?: boolean;
  /** How many updates fail before one succeeds. */
  failUpdates?: number;
  /** How many of the owner's reads fail before one succeeds. */
  failReads?: number;
  /** How many of the owner's reads succeed before every later one fails. */
  failReadsAfter?: number;
  /** Updates wait until this hold is released. */
  holdUpdates?: HeldAnswer;
}): Record<string, RouteHandler> {
  let storedRunId = currentRunId;
  let updatesToFail = failUpdates;
  let readsToFail = failReads;
  let readsAnswered = 0;
  const row = () => ({ report_id: reportId, current_run_id: storedRunId, legacy_report_id: null });
  return {
    // The households on its Household tab, read as a re-run starts: none.
    ...reportHouseholdRoutes({ userReportId: rowId }),
    [sharedReportPath(rowId)]: () =>
      jsonResponse(v2ItemEnvelope(sharedReportItem({ id: rowId, ...row() }))),
    // A reader who doesn't own the row has none of their own user-report
    // associations, so the cover offers to save a copy.
    ...(owner ? {} : { [SAVED_REPORTS_PATH]: () => pageResponse([]) }),
    [savedReportPath(rowId)]: async (_url, request) => {
      if (!owner) {
        return errorResponse(404, 'Not found');
      }
      if (request.method === 'GET' && readsToFail > 0) {
        readsToFail -= 1;
        return errorResponse(503, 'The database is unavailable.');
      }
      if (request.method === 'GET' && failReadsAfter !== undefined) {
        readsAnswered += 1;
        if (readsAnswered > failReadsAfter) {
          return errorResponse(503, 'The database is unavailable.');
        }
      }
      if (request.method === 'PATCH') {
        await holdUpdates?.released;
        if (updatesToFail > 0) {
          updatesToFail -= 1;
          return errorResponse(503, 'The database is unavailable.');
        }
        const body = await request.clone().json();
        if ('current_run_id' in body) {
          storedRunId = body.current_run_id;
        }
      }
      return itemResponse(reportItem({ id: rowId, ...row() }));
    },
  };
}

/**
 * An economy report's routes: its reads by run (the saved report's
 * current run answers `currentRead`), its run list and its re-run, with
 * its saved report's routes.
 */
function reportRoutes({
  currentRead,
  currentRunId = V2_REPORT_RUN_ID,
  readByRun = {},
  runs = () => runList([]),
  rerun,
  owner,
  failUpdates,
  failReads,
  failReadsAfter,
  holdUpdates,
}: {
  currentRead?: () => unknown;
  currentRunId?: string | null;
  /** Each run's read; one may answer later, as a promise. */
  readByRun?: Record<string, () => unknown>;
  runs?: () => Response;
  /** The re-run's answer (a report, or a Response for an error); it may answer later. */
  rerun?: () => unknown;
  owner?: boolean;
  failUpdates?: number;
  failReads?: number;
  failReadsAfter?: number;
  holdUpdates?: HeldAnswer;
}): Record<string, RouteHandler> {
  const reads: Record<string, () => unknown> = {
    ...(currentRunId && currentRead ? { [currentRunId]: currentRead } : {}),
    ...readByRun,
  };
  return {
    ...savedReportRoutes({
      rowId: ROW_ID,
      reportId: V2_ECONOMY_REPORT_ID,
      currentRunId,
      owner,
      failUpdates,
      failReads,
      failReadsAfter,
      holdUpdates,
    }),
    [reportPath(V2_ECONOMY_REPORT_ID)]: async (url) => {
      const runId = url.searchParams.get('run_id');
      const read = runId ? reads[runId] : undefined;
      return read
        ? jsonResponse(v2ItemEnvelope(await read()))
        : jsonResponse(v2ErrorBody('No such run'), 404);
    },
    [runsPath(V2_ECONOMY_REPORT_ID)]: async (_url, request) => {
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
/** The budget window its saved report shows, on the fixtures' versions: out of date. */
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
const OLD_WINDOW_LINE = 'policyengine.py v. 4.18.11 · Calculated Oct. 29, 2026';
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
 * A budget window's routes, with its saved report, whose current run is
 * the window's run in the fixtures: the window read by run (`run_id`),
 * each year read with `year` as an economy report under the window's ID,
 * the window's run list, and its re-run.
 */
function windowRoutes({
  readByRun,
  rerun,
  holdYearReadsAt,
  currentRunId = V2_BUDGET_WINDOW_RUN_ID,
  runs = () => [],
}: {
  /** The window's saved report's current run. */
  currentRunId?: string | null;
  /** The window's runs, newest first, as API v2 lists them; none by default. */
  runs?: () => unknown[];
  readByRun: Record<string, () => ReturnType<typeof v2BudgetWindowReport>>;
  rerun: () => ReturnType<typeof v2BudgetWindowReport>;
  /** Year reads at this run wait until the hold is released. */
  holdYearReadsAt?: { runId: string; hold: HeldAnswer };
}): Record<string, RouteHandler> {
  return {
    ...savedReportRoutes({
      rowId: WINDOW_ROW_ID,
      reportId: V2_BUDGET_WINDOW_REPORT_ID,
      currentRunId,
    }),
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
      const read = runId ? readByRun[runId] : undefined;
      return read
        ? jsonResponse(v2ItemEnvelope(read()))
        : jsonResponse(v2ErrorBody('No such run'), 404);
    },
    [runsPath(V2_BUDGET_WINDOW_REPORT_ID)]: async (_url, request) => {
      if (request.method === 'POST') {
        return jsonResponse(v2ItemEnvelope(rerun()), 201);
      }
      return jsonResponse({
        status: 'ok',
        message: null,
        result: {
          report_id: V2_BUDGET_WINDOW_REPORT_ID,
          kind: 'budget_window',
          items: runs(),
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

/** The requests the stub received with this method, in order. */
const requestsWithMethod = (fetchStub: ReturnType<typeof stubPublicApiFetch>, method: string) =>
  fetchStub.mock.calls
    .map(([input, init]) =>
      input instanceof Request
        ? input
        : new Request(new URL(String(input), 'http://localhost'), init)
    )
    .filter((request) => request.method === method);

/** The API paths of the POST requests the stub received, in order. */
const posts = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
  requestsWithMethod(fetchStub, 'POST').map((request) => publicApiPathOf(new URL(request.url)));

/** The bodies of the updates of the household on the saved report's Household tab, in order. */
const linkUpdates = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
  Promise.all(
    requestsWithMethod(fetchStub, 'PATCH')
      .filter(
        (request) =>
          publicApiPathOf(new URL(request.url)) ===
          `${reportHouseholdsPath(ROW_ID)}/${REPORT_HOUSEHOLD_LINK_ID}`
      )
      .map((request) => request.clone().json())
  );

/**
 * The household report the saved report's Household tab links: its
 * re-run, answered with a new run, and its reads by run, which answer
 * whatever `newRunRead` gives at the time.
 */
function linkedHouseholdReportRoutes(newRunRead: () => unknown): Record<string, RouteHandler> {
  return {
    [runsPath(V2_HOUSEHOLD_REPORT_IDS.REPORT)]: (_url, request) =>
      request.method === 'POST'
        ? jsonResponse(v2ItemEnvelope(rerunHouseholdReportItem('pending')), 201)
        : jsonResponse(v2ErrorBody('Not expected'), 500),
    [reportPath(V2_HOUSEHOLD_REPORT_IDS.REPORT)]: () => jsonResponse(v2ItemEnvelope(newRunRead())),
  };
}

/** The bodies of the updates of a saved report, in order. */
const savedReportUpdates = (fetchStub: ReturnType<typeof stubPublicApiFetch>, rowId: string) =>
  Promise.all(
    requestsWithMethod(fetchStub, 'PATCH')
      .filter((request) => publicApiPathOf(new URL(request.url)) === savedReportPath(rowId))
      .map((request) => request.clone().json())
  );

interface RenderPageOptions {
  /** The session; null when sign-in is off and reports are saved only in this browser. */
  auth?: AuthContextValue | null;
  queryClient?: QueryClient;
  /** The link: a saved report's ID, or, without an account, a v2 report's own. */
  link?: string;
  search?: string;
}

function renderPage({
  auth = makeAuthValue(),
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  link = ROW_ID,
  search = '',
}: RenderPageOptions = {}) {
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const pageAt = (pageSearch: string) => {
    const page = (
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${link}`, search: pageSearch }}>
          <NavigationProvider value={navigation}>
            <FlagshipReportPage userReportId={link} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    );
    return auth ? <AuthTestProvider value={auth}>{page}</AuthTestProvider> : page;
  };
  const { unmount, rerender } = render(pageAt(search));
  /** The same page, still open, at another query string, as after the reader follows a link. */
  const openAt = (nextSearch: string) => rerender(pageAt(nextSearch));
  return { queryClient, unmount, navigation, openAt };
}

/** The keys of the queries a view is reading now, of one kind. */
const activeQueryKeys = (queryClient: QueryClient, kind: string) =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey: [kind], type: 'active' })
    .map((query) => query.queryKey);

/** The Run history tab's table, once it shows. */
const findHistoryTable = () => screen.findByRole('table', { name: 'Run history' });

/** The rows of the Run history table under its column names. */
const historyRows = (table: HTMLElement) => within(table).getAllByRole('row').slice(1);

/** Each run's "Run" cell, newest first. */
const runTexts = (table: HTMLElement) =>
  historyRows(table).map((row) => within(row).getAllByRole('cell')[0].textContent);

/** Clicks the out-of-date notice's re-run. */
async function rerunFromNotice(user: ReturnType<typeof userEvent.setup>) {
  const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
  await user.click(within(notice).getByRole('button', { name: RERUN_BUTTON }));
}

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
    // A test may leave the tab unfocused. Focus is restored once its page
    // is gone, so that no query of the page is read again on the change.
    cleanup();
    focusManager.setFocused(undefined);
  });

  describe("the owner's saved report", () => {
    test('given a report calculated on an older version then its results show, marked out of date', async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({ currentRead: outOfDateReport }),
      });

      // When
      renderPage();

      // Then
      expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(notice).not.toHaveTextContent(NEW_VERSIONS_TEXT);
      expect(await within(notice).findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(posts(fetchStub)).toHaveLength(0);
    });

    test('when the owner re-runs it then the earlier results stay until the new run succeeds, which the saved report then names', async () => {
      // Given
      const user = userEvent.setup();
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
      });
      renderPage();

      // When
      await rerunFromNotice(user);

      // Then
      expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Validation' })).toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);

      // When
      newRunRead = succeededNewReport;

      // Then
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      expect(screen.queryByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).not.toBeInTheDocument();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
    });

    test('given a re-run calculating then reading the report again keeps the earlier results', async () => {
      // Given
      const user = userEvent.setup();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: pendingNewReport },
          rerun: pendingNewReport,
        }),
      });
      const { queryClient } = renderPage();
      await rerunFromNotice(user);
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

    test("given the saved report's run failed then the error page's Try again re-runs the report, and its success is saved", async () => {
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
        ...reportRoutes({
          currentRunId: FAILED_RUN_ID,
          currentRead: failedOnlyReport,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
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
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
    });

    test('given a re-run that switched then the page opened again shows the new run', async () => {
      // Given
      const user = userEvent.setup();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          runs: () => runList([newRun(), v2EconomyRun()]),
          rerun: succeededNewReport,
        }),
      });
      const first = renderPage();
      await rerunFromNotice(user);
      await screen.findByText(NEW_LINE);

      // When
      first.unmount();
      renderPage();

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
    });

    test('given someone else already calculated the report on the current versions then only the re-run is offered, and it joins their run', async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          runs: () => runList([newRun(), v2EconomyRun()]),
          rerun: succeededNewReport,
        }),
      });
      renderPage();
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      await waitFor(() =>
        expect(requestsTo(fetchStub, runsPath(V2_ECONOMY_REPORT_ID))).not.toHaveLength(0)
      );
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Then
      expect(
        within(notice).queryByRole('button', { name: 'Show the updated results' })
      ).not.toBeInTheDocument();
      expect(notice).not.toHaveTextContent('are ready');

      // When
      await user.click(within(notice).getByRole('button', { name: RERUN_BUTTON }));

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });

    test('given a re-run still calculating then the page opened again shows its progress and switches when it succeeds', async () => {
      // Given
      const user = userEvent.setup();
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
      });
      const first = renderPage();
      await rerunFromNotice(user);
      await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`);

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient });

      // Then
      expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();

      // When
      newRunRead = succeededNewReport;

      // Then
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
    });

    test('given a re-run that failed then the earlier results stay with the failure, also when the page is opened again', async () => {
      // Given
      const user = userEvent.setup();
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
      });
      const first = renderPage();
      await rerunFromNotice(user);
      await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`);

      // When
      newRunRead = failedNewReport;

      // Then
      const failure = await screen.findByRole('alert', {}, FOLLOW_TIMEOUT);
      expect(failure).toHaveTextContent('The re-run failed');
      expect(failure).toHaveTextContent('The worker was lost.');
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(vi.mocked(ReportCalculationError)).not.toHaveBeenCalled();

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient });

      // Then
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('The worker was lost.');
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);
    });

    test('given the reader leaves while the re-run request is answered then the page opened again follows it', async () => {
      // Given
      const user = userEvent.setup();
      const rerunAnswer = holdAnswer();
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: async () => {
            await rerunAnswer.released;
            return pendingNewReport();
          },
        }),
      });
      const first = renderPage();
      await rerunFromNotice(user);

      // When
      first.unmount();
      rerunAnswer.release();
      await new Promise((resolve) => setTimeout(resolve, 50));
      renderPage({ queryClient: first.queryClient });

      // Then
      expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();

      // When
      newRunRead = succeededNewReport;

      // Then
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
    });

    test('given the page opened again before the re-run request is answered then it follows the re-run once answered', async () => {
      // Given
      const user = userEvent.setup();
      const rerunAnswer = holdAnswer();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: pendingNewReport },
          rerun: async () => {
            await rerunAnswer.released;
            return pendingNewReport();
          },
        }),
      });
      const first = renderPage();
      await rerunFromNotice(user);

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient });
      await screen.findByText(OLD_LINE);
      rerunAnswer.release();

      // Then
      expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
    });

    test('given the new run could not be saved as current then its results show with the failure, and Try again saves it', async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          rerun: succeededNewReport,
          failUpdates: 1,
        }),
      });
      renderPage();
      await rerunFromNotice(user);

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      const failure = await screen.findByRole('alert');
      expect(failure).toHaveTextContent('Could not save these results to the report');

      // When
      await user.click(within(failure).getByRole('button', { name: 'Try again' }));

      // Then
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
        { current_run_id: NEW_RUN_ID, validation: null },
        { current_run_id: NEW_RUN_ID, validation: null },
      ]);
    });

    test('given a saved report with no current run then opening it starts its first run, shows its progress, and saves the run once it succeeds', async () => {
      // Given
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
      });

      // When
      renderPage();

      // Then
      expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
      expect(screen.queryByText('Not calculated yet')).not.toBeInTheDocument();

      // When
      newRunRead = succeededNewReport;

      // Then
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });

    test("given the Run history tab then each other run that succeeded links to it by ?run=, opening that run's Overview", async () => {
      // Given
      const failedRun = newRun({ id: FAILED_RUN_ID, status: 'failed', completed_at: null });
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          runs: () => runList([newRun(), failedRun, v2EconomyRun()]),
        }),
      });

      // When
      renderPage({ search: `?tab=${RUN_HISTORY_TAB}` });

      // Then
      const history = await findHistoryTable();
      const links = within(history).getAllByRole('link');
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        `/us/report/${ROW_ID}?run=${NEW_RUN_ID}`,
      ]);
    });

    test('given a report with more than one run then a Run history tab lists them, and the cover keeps only the versions sentence', async () => {
      // Given
      const user = userEvent.setup();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: succeededNewReport,
          currentRunId: NEW_RUN_ID,
          readByRun: { [V2_REPORT_RUN_ID]: () => v2EconomyReport() },
          runs: () => runList([newRun(), v2EconomyRun()]),
        }),
      });
      const { navigation, openAt } = renderPage();

      // When
      await user.click(await screen.findByRole('tab', { name: 'Run history' }));

      // Then
      expect(navigation.push).toHaveBeenCalledWith(`/us/report/${ROW_ID}?tab=${RUN_HISTORY_TAB}`);

      // When: the page follows that address
      openAt(`?tab=${RUN_HISTORY_TAB}`);

      // Then
      const history = await findHistoryTable();
      expect(runTexts(history)).toEqual([
        `November 26, 2026 · Complete · ${NEW_VERSIONS_TEXT} · Shown · Current`,
        'October 29, 2026 · Complete · PolicyEngine.py 4.18.11, policyengine-us 1.420.0 · View',
      ]);
      const cover = screen.getByRole('banner');
      expect(within(cover).getByText(NEW_LINE)).toBeInTheDocument();
      expect(within(cover).queryByRole('button', { name: 'Run history' })).not.toBeInTheDocument();
      expect(within(cover).queryByRole('table', { name: 'Run history' })).not.toBeInTheDocument();
    });

    test('given a report with one run then it has no Run history tab, and the cover keeps the versions sentence', async () => {
      // Given
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: succeededNewReport,
          currentRunId: NEW_RUN_ID,
          runs: () => runList([newRun()]),
        }),
      });
      const { queryClient } = renderPage();

      // When: the report and its runs have been read
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      await waitFor(() =>
        expect(
          queryClient.getQueryState(v2ReportRunsQueryKey('us', V2_ECONOMY_REPORT_ID))?.status
        ).toBe('success')
      );

      // Then
      expect(screen.getByRole('tab', { name: 'Validation' })).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Run history' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Run history' })).not.toBeInTheDocument();
    });

    test("given a link opening the Run history tab whose runs can't be read then the tab says so and reads them again on request", async () => {
      // Given: the first listing of the runs fails, the next answers
      const user = userEvent.setup();
      let runsAnswer = () => jsonResponse(v2ErrorBody('The database is unavailable.'), 503);
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: succeededNewReport,
          currentRunId: NEW_RUN_ID,
          readByRun: { [V2_REPORT_RUN_ID]: () => v2EconomyReport() },
          runs: () => runsAnswer(),
        }),
      });
      renderPage({ search: `?tab=${RUN_HISTORY_TAB}` });

      // When
      expect(await screen.findByText('Could not load the run history')).toBeInTheDocument();
      runsAnswer = () => runList([newRun(), v2EconomyRun()]);
      await user.click(screen.getByRole('button', { name: 'Try again' }));

      // Then
      expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('Run history');
      const history = await findHistoryTable();
      expect(historyRows(history)).toHaveLength(2);
    });

    test("given a page opened at a run other than the saved report's current one then it links back to the current results, offering no other change", async () => {
      // Given
      const user = userEvent.setup();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: {
            [V2_OTHER_REPORT_RUN_ID]: () =>
              v2EconomyReport({
                current_versions: { ...NEW_VERSIONS },
                run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }),
              }),
          },
          runs: () => runList([v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }), v2EconomyRun()]),
        }),
      });
      const { navigation } = renderPage({
        search: `?run=${V2_OTHER_REPORT_RUN_ID}&tab=economy`,
      });

      // When
      const back = await screen.findByRole('link', { name: 'View the current results' });

      // Then
      expect(back).toHaveAttribute('href', `/us/report/${ROW_ID}?tab=economy`);
      expect(screen.queryByRole('button', { name: /current/i })).not.toBeInTheDocument();

      // When
      await user.click(back);

      // Then
      expect(navigation.push).toHaveBeenCalledWith(`/us/report/${ROW_ID}?tab=economy`);
    });

    test("given the Run history tab of a page opened at a run other than the saved report's current one then the current run links to the saved report's Overview", async () => {
      // Given
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: {
            [V2_OTHER_REPORT_RUN_ID]: () =>
              v2EconomyReport({
                current_versions: { ...NEW_VERSIONS },
                run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }),
              }),
          },
          runs: () => runList([v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }), v2EconomyRun()]),
        }),
      });

      // When
      renderPage({ search: `?run=${V2_OTHER_REPORT_RUN_ID}&tab=${RUN_HISTORY_TAB}` });

      // Then: the current run links to the saved report itself, with no section named
      const history = await findHistoryTable();
      expect(
        within(history)
          .getAllByRole('link')
          .map((link) => link.getAttribute('href'))
      ).toEqual([`/us/report/${ROW_ID}`]);
    });

    test('given the owner re-runs from a page opened at another run, joining the current run, then the link names no run and the saved report is left as it is', async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: succeededNewReport,
          currentRunId: NEW_RUN_ID,
          readByRun: {
            [V2_OTHER_REPORT_RUN_ID]: () =>
              v2EconomyReport({
                current_versions: { ...NEW_VERSIONS },
                run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }),
              }),
          },
          rerun: succeededNewReport,
        }),
      });
      const { navigation } = renderPage({ search: `?run=${V2_OTHER_REPORT_RUN_ID}&tab=economy` });

      // When
      await rerunFromNotice(user);

      // Then: the run it joined is the current one already, so the saved report is not updated
      await waitFor(() =>
        expect(navigation.replace).toHaveBeenCalledWith(`/us/report/${ROW_ID}?tab=economy`)
      );
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);
    });

    test("given a budget window's report then one re-run runs the window alone, reads its years at the new run, and saves that run", async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...windowRoutes({
          readByRun: { [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow, [NEW_WINDOW_RUN_ID]: newWindow },
          rerun: newWindow,
        }),
      });
      const { queryClient } = renderPage({ link: WINDOW_ROW_ID });

      // When
      await rerunFromNotice(user);

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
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
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, WINDOW_ROW_ID)).toEqual([
          { current_run_id: NEW_WINDOW_RUN_ID, validation: null },
        ])
      );
    });

    test("given a budget window's report with more than one run then its All years view has an Overview tab, a Python tab, a Run history tab, which lists the runs, and a Report settings tab", async () => {
      // Given
      const user = userEvent.setup();
      stubPublicApiFetch({
        ...baseRoutes,
        ...windowRoutes({
          currentRunId: NEW_WINDOW_RUN_ID,
          readByRun: { [NEW_WINDOW_RUN_ID]: newWindow, [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow },
          rerun: newWindow,
          runs: () => [newWindowRun(), outOfDateWindow().run],
        }),
      });
      const { navigation, openAt } = renderPage({ link: WINDOW_ROW_ID });

      // When
      await user.click(await screen.findByRole('tab', { name: 'Run history' }));

      // Then: the All years view shows in the Overview tab
      expect(
        within(screen.getByRole('tablist', { name: 'Report years' })).getByRole('tab', {
          selected: true,
        })
      ).toHaveAccessibleName(/^All years/);
      expect(
        within(screen.getByRole('tablist', { name: 'Report sections' }))
          .getAllByRole('tab')
          .map((tab) => tab.textContent)
      ).toEqual(['Overview', 'Python', 'Run history', 'Report settings']);
      expect(navigation.push).toHaveBeenCalledWith(
        `/us/report/${WINDOW_ROW_ID}?tab=${RUN_HISTORY_TAB}`
      );

      // When: the page follows that address
      openAt(`?tab=${RUN_HISTORY_TAB}`);

      // Then
      const history = await findHistoryTable();
      expect(historyRows(history)).toHaveLength(2);
      expect(
        within(history)
          .getAllByRole('link')
          .map((link) => link.getAttribute('href'))
      ).toEqual([`/us/report/${WINDOW_ROW_ID}?run=${V2_BUDGET_WINDOW_RUN_ID}`]);
    });

    test("given a budget window's re-run that fails then its earlier years stay, with the failure", async () => {
      // Given
      const user = userEvent.setup();
      let newWindowRead = pendingNewWindow;
      stubPublicApiFetch({
        ...baseRoutes,
        ...windowRoutes({
          readByRun: {
            [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow,
            [NEW_WINDOW_RUN_ID]: () => newWindowRead(),
          },
          rerun: pendingNewWindow,
        }),
      });
      renderPage({ link: WINDOW_ROW_ID });
      await rerunFromNotice(user);
      await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`);

      // When
      newWindowRead = failedNewWindow;

      // Then
      const failure = await screen.findByRole('alert', {}, FOLLOW_TIMEOUT);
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
          readByRun: { [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow, [NEW_WINDOW_RUN_ID]: newWindow },
          rerun: newWindow,
          holdYearReadsAt: { runId: NEW_WINDOW_RUN_ID, hold: yearReadsAtNewRun },
        }),
      });
      renderPage({ link: WINDOW_ROW_ID });

      // When
      await rerunFromNotice(user);
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Then: the new run succeeded, but its years are still being read
      expect(screen.getByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();

      // When
      yearReadsAtNewRun.release();

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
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
          readByRun: {
            [V2_BUDGET_WINDOW_RUN_ID]: windowWithFailedYear,
            [NEW_WINDOW_RUN_ID]: pendingNewWindow,
          },
          rerun: pendingNewWindow,
        }),
      });
      renderPage({ link: WINDOW_ROW_ID, search: '?tab=economy' });
      await user.click(await screen.findByRole('tab', { name: /^2027,/ }));
      expect(await screen.findByText('Could not calculate 2027')).toBeInTheDocument();

      // When
      await user.click(screen.getAllByRole('button', { name: 'Try again' })[0]);

      // Then
      expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
      expect(screen.queryByText('Could not calculate 2027')).not.toBeInTheDocument();
      expect(screen.getByText('Calculating 2027')).toBeInTheDocument();
    });

    test('given an admin owner and a run on the current versions then a forced recalculation is offered', async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        '/v2/me': adminMe,
        ...reportRoutes({
          currentRead: () => v2EconomyReport(),
          rerun: () => v2EconomyReport(),
        }),
      });
      renderPage({ auth: signedInAuthValue() });

      // When
      await user.click(await screen.findByRole('button', { name: 'Re-run on the same version' }));

      // Then
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      await waitFor(() => expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]));
      const [forced] = requestsWithMethod(fetchStub, 'POST');
      expect(await forced.clone().json()).toEqual({ force: true, include_cliffs: false });
    });

    test('given an admin’s refused recalculation then the page opened again tries it again forced', async () => {
      // Given
      const user = userEvent.setup();
      let rerunAnswers = 0;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        '/v2/me': adminMe,
        ...reportRoutes({
          currentRead: () => v2EconomyReport(),
          rerun: () => {
            rerunAnswers += 1;
            return jsonResponse(v2ErrorBody('The simulation service is unavailable.'), 503);
          },
        }),
      });
      const first = renderPage({ auth: signedInAuthValue() });
      await user.click(await screen.findByRole('button', { name: 'Re-run on the same version' }));
      await screen.findByText(/The simulation service is unavailable./);

      // When
      first.unmount();
      renderPage({ auth: signedInAuthValue(), queryClient: first.queryClient });
      await user.click(await screen.findByRole('button', { name: 'Try again' }));

      // Then
      await waitFor(() => expect(rerunAnswers).toBe(2));
      const bodies = await Promise.all(
        requestsWithMethod(fetchStub, 'POST').map((request) => request.clone().json())
      );
      expect(bodies).toEqual([
        { force: true, include_cliffs: false },
        { force: true, include_cliffs: false },
      ]);
    });

    test('given an owner who is not an admin and a run on the current versions then nothing is offered', async () => {
      // Given
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({ currentRead: () => v2EconomyReport() }),
      });

      // When
      renderPage();

      // Then
      expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Re-run on the same version' })
      ).not.toBeInTheDocument();
    });
  });

  describe("the owner's saved report with a household on its Household tab", () => {
    /** The household on the tab, at its household report's first run. */
    const householdRoutes = (options: { failListReads?: number; failUpdates?: number } = {}) =>
      reportHouseholdRoutes({
        userReportId: ROW_ID,
        links: [reportHouseholdLinkItem(ROW_ID)],
        ...options,
      });

    test('when the owner re-runs it then the household runs again with it, and once both succeed the household is saved at its new run and the page switches', async () => {
      // Given
      const user = userEvent.setup();
      let newRunRead = pendingNewReport;
      let householdRead = () => rerunHouseholdReportItem('running');
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
        ...householdRoutes(),
        ...linkedHouseholdReportRoutes(() => householdRead()),
      });
      renderPage();

      // When
      await rerunFromNotice(user);

      // Then
      expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
      await waitFor(() =>
        expect(posts(fetchStub)).toEqual([
          runsPath(V2_ECONOMY_REPORT_ID),
          runsPath(V2_HOUSEHOLD_REPORT_IDS.REPORT),
        ])
      );

      // When: the report's own run succeeds first
      newRunRead = succeededNewReport;

      // Then
      expect(
        await screen.findByText('1 of 2 calculations complete', {}, FOLLOW_TIMEOUT)
      ).toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(await linkUpdates(fetchStub)).toEqual([]);

      // When
      householdRead = () => rerunHouseholdReportItem('succeeded');

      // Then: the household is saved at its new run before the page switches
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      expect(await linkUpdates(fetchStub)).toEqual([{ current_run_id: LINKED_HOUSEHOLD_RERUN_ID }]);
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
    }, 15_000);

    test("when the household's new run fails then the whole re-run fails, though the report's own run succeeded, and the page keeps its earlier results", async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          rerun: pendingNewReport,
        }),
        ...householdRoutes(),
        ...linkedHouseholdReportRoutes(() => rerunHouseholdReportItem('failed')),
      });
      renderPage();

      // When
      await rerunFromNotice(user);

      // Then
      const failure = await screen.findByRole('alert', {}, FOLLOW_TIMEOUT);
      expect(failure).toHaveTextContent('The re-run failed');
      expect(failure).toHaveTextContent('The model has no input named eitc_bonus.');
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(await linkUpdates(fetchStub)).toEqual([]);
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);
    }, 10_000);

    test("given the report's households can't be read then the re-run fails, saying so, runs nothing, and Try again reads them and runs everything", async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: pendingNewReport },
          rerun: pendingNewReport,
        }),
        ...householdRoutes({ failListReads: 1 }),
        ...linkedHouseholdReportRoutes(() => rerunHouseholdReportItem('running')),
      });
      renderPage();

      // When
      await rerunFromNotice(user);

      // Then
      const failure = await screen.findByRole('alert');
      expect(failure).toHaveTextContent('The re-run failed');
      expect(failure).toHaveTextContent("Could not load the report's households");
      expect(posts(fetchStub)).toEqual([]);

      // When
      await user.click(within(failure).getByRole('button', { name: 'Try again' }));

      // Then
      await waitFor(() =>
        expect(posts(fetchStub)).toEqual([
          runsPath(V2_ECONOMY_REPORT_ID),
          runsPath(V2_HOUSEHOLD_REPORT_IDS.REPORT),
        ])
      );
    });

    test("given the household's new run could not be saved then the page switches and says so, and Try again saves it", async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          rerun: succeededNewReport,
        }),
        ...householdRoutes({ failUpdates: 1 }),
        ...linkedHouseholdReportRoutes(() => rerunHouseholdReportItem('succeeded')),
      });
      renderPage();

      // When
      await rerunFromNotice(user);

      // Then
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      const failure = await screen.findByRole('alert');
      expect(failure).toHaveTextContent("Could not save the households' new results");

      // When
      await user.click(within(failure).getByRole('button', { name: 'Try again' }));

      // Then
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
      expect(await linkUpdates(fetchStub)).toEqual([
        { current_run_id: LINKED_HOUSEHOLD_RERUN_ID },
        { current_run_id: LINKED_HOUSEHOLD_RERUN_ID },
      ]);
    }, 10_000);
  });

  describe("the owner's saved report, kept for the session and read again", () => {
    /** Another saved report of the same report. */
    const OTHER_ROW_ID = '88888888-8888-4888-8888-888888888888';

    test('given a first run still calculating when the page is opened again then it is followed and saved once it succeeds', async () => {
      // Given
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
      });
      const first = renderPage();
      await screen.findByText('Calculating the results for California');

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient });
      await screen.findByText('Calculating the results for California');
      newRunRead = succeededNewReport;

      // Then
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });

    test('given a re-run of one saved report left calculating then another saved report of the same report neither follows nor saves it', async () => {
      // Given
      const user = userEvent.setup();
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
        ...savedReportRoutes({
          rowId: OTHER_ROW_ID,
          reportId: V2_ECONOMY_REPORT_ID,
          currentRunId: V2_REPORT_RUN_ID,
        }),
      });
      const first = renderPage();
      await rerunFromNotice(user);
      await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`);

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient, link: OTHER_ROW_ID });

      // Then
      expect(await screen.findByRole('region', { name: OUT_OF_DATE })).toBeInTheDocument();
      await waitFor(() =>
        expect(requestsTo(fetchStub, savedReportPath(OTHER_ROW_ID)).length).toBeGreaterThan(0)
      );
      expect(screen.queryByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).not.toBeInTheDocument();

      // When: the re-run succeeds, and a page following it would have read it by now
      newRunRead = succeededNewReport;
      await new Promise((resolve) => setTimeout(resolve, 3500));

      // Then
      expect(screen.queryByText(NEW_LINE)).not.toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(await savedReportUpdates(fetchStub, OTHER_ROW_ID)).toEqual([]);
    });

    test("given the owner's re-run was refused then a reader of someone else's saved report of the same report sees no failure", async () => {
      // Given
      const user = userEvent.setup();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          rerun: () => jsonResponse(v2ErrorBody('The simulation service is unavailable.'), 503),
        }),
        ...savedReportRoutes({
          rowId: OTHER_ROW_ID,
          reportId: V2_ECONOMY_REPORT_ID,
          currentRunId: V2_REPORT_RUN_ID,
          owner: false,
        }),
      });
      const first = renderPage();
      await rerunFromNotice(user);
      await screen.findByText(/The simulation service is unavailable./);

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient, link: OTHER_ROW_ID });

      // Then
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    });

    test("given the owner's saved report could not be read then it says so, and Try again reads it again and starts the first run", async () => {
      // Given: both reads of the owner's saved report fail (one try, one retry)
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          readByRun: { [NEW_RUN_ID]: pendingNewReport },
          rerun: pendingNewReport,
          failReads: 2,
        }),
      });
      renderPage();

      // Then
      expect(
        await screen.findByText('Could not load the report', {}, { timeout: 4000 })
      ).toBeInTheDocument();
      expect(screen.queryByText('Not calculated yet')).not.toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([]);

      // When
      await user.click(screen.getByRole('button', { name: 'Try again' }));

      // Then
      expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });

    test("given the owner's saved report could not be read then its results show with that failure, and Try again offers the re-run", async () => {
      // Given
      const user = userEvent.setup();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({ currentRead: outOfDateReport, failReads: 2 }),
      });
      renderPage();

      // Then
      const failure = await screen.findByRole('alert', {}, { timeout: 4000 });
      expect(failure).toHaveTextContent('Could not check whether this saved report is yours');
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();

      // When
      await user.click(within(failure).getByRole('button', { name: 'Try again' }));

      // Then
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(await within(notice).findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    test("given a budget window's saved report with no current run then the years its first run has finished show without being called an earlier run", async () => {
      // Given: the first run has calculated 2026, and calculates 2027 and 2028
      const firstRun = () =>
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
          currentRunId: null,
          readByRun: { [NEW_WINDOW_RUN_ID]: firstRun },
          rerun: firstRun,
        }),
      });

      // When
      renderPage({ link: WINDOW_ROW_ID });

      // Then
      expect(await screen.findByText(`Calculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
      expect(screen.queryByText(/^Recalculating on/)).not.toBeInTheDocument();
      expect(screen.queryByText(/from the earlier run/)).not.toBeInTheDocument();
    });

    test('given the page closed before a re-run is saved then the save still goes through but the page is not opened again', async () => {
      // Given: a budget window opened at its current run, whose new run's years are held
      const user = userEvent.setup();
      const yearReadsAtNewRun = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...windowRoutes({
          readByRun: { [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow, [NEW_WINDOW_RUN_ID]: newWindow },
          rerun: newWindow,
          holdYearReadsAt: { runId: NEW_WINDOW_RUN_ID, hold: yearReadsAtNewRun },
        }),
      });
      const page = renderPage({ link: WINDOW_ROW_ID, search: `?run=${V2_BUDGET_WINDOW_RUN_ID}` });
      await rerunFromNotice(user);
      await screen.findByText('Loading the new results');

      // When
      page.unmount();
      yearReadsAtNewRun.release();

      // Then
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, WINDOW_ROW_ID)).toEqual([
          { current_run_id: NEW_WINDOW_RUN_ID, validation: null },
        ])
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(page.navigation.replace).not.toHaveBeenCalled();
    });

    test("given a budget window's first run that fails then its finished years stay with the failure, not called a re-run's", async () => {
      // Given: the first run has calculated 2026, and calculates 2027 and 2028
      const firstRunYears = (status: 'running' | 'failed') => [
        v2BudgetWindowYear(2026, { ...NEW_VERSIONS }),
        v2BudgetWindowYear(2027, {
          ...NEW_VERSIONS,
          status,
          completed_at: null,
          error_message: status === 'failed' ? 'A year failed' : null,
        }),
        v2BudgetWindowYear(2028, {
          ...NEW_VERSIONS,
          status: status === 'failed' ? 'failed' : 'pending',
          started_at: null,
          completed_at: null,
        }),
      ];
      const firstRun = (status: 'running' | 'failed') => () =>
        v2BudgetWindowReport({
          current_versions: { ...NEW_VERSIONS },
          status,
          run: newWindowRun({
            status,
            completed_at: null,
            error_message: status === 'failed' ? 'A year failed' : null,
            years: firstRunYears(status),
          }),
        });
      let firstRunRead = firstRun('running');
      stubPublicApiFetch({
        ...baseRoutes,
        ...windowRoutes({
          currentRunId: null,
          readByRun: { [NEW_WINDOW_RUN_ID]: () => firstRunRead() },
          rerun: firstRun('running'),
        }),
      });
      renderPage({ link: WINDOW_ROW_ID });
      await screen.findByText(`Calculating on ${NEW_VERSIONS_TEXT}`);

      // When
      firstRunRead = firstRun('failed');

      // Then: the notice and the failed year each say so
      const alertTexts = () =>
        screen.queryAllByRole('alert').map((alert) => alert.textContent ?? '');
      await waitFor(
        () =>
          expect(alertTexts().some((text) => text.includes('The calculation failed'))).toBe(true),
        FOLLOW_TIMEOUT
      );
      expect(alertTexts().join(' ')).toContain('A year failed');
      expect(alertTexts().join(' ')).not.toMatch(/re-run|from the earlier run/);
    }, 10_000);

    test('given a first run whose save failed then a later re-run keeps its results until the new run succeeds', async () => {
      // Given: the first run joins a run on an older version, whose save fails
      const user = userEvent.setup();
      const firstRunReport = () =>
        v2EconomyReport({
          current_versions: { ...NEW_VERSIONS },
          run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }),
        });
      let rerunCalls = 0;
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          readByRun: { [V2_OTHER_REPORT_RUN_ID]: firstRunReport, [NEW_RUN_ID]: pendingNewReport },
          rerun: () => (rerunCalls++ === 0 ? firstRunReport() : pendingNewReport()),
          failUpdates: 1,
        }),
      });
      renderPage();
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not save these results to the report'
      );

      // When
      await rerunFromNotice(user);

      // Then
      expect(await screen.findByText(`Recalculating on ${NEW_VERSIONS_TEXT}`)).toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(screen.queryByText('Calculating the results for California')).not.toBeInTheDocument();
    });

    test('given the reader opens another run while the new run is being saved then the save leaves the URL alone', async () => {
      // Given: a re-run that succeeds at once, whose save is held
      const user = userEvent.setup();
      const updates = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: {
            [NEW_RUN_ID]: succeededNewReport,
            [V2_OTHER_REPORT_RUN_ID]: () =>
              v2EconomyReport({
                current_versions: { ...NEW_VERSIONS },
                run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }),
              }),
          },
          rerun: succeededNewReport,
          holdUpdates: updates,
        }),
      });
      const page = renderPage({ search: `?run=${V2_REPORT_RUN_ID}` });
      await rerunFromNotice(user);
      await screen.findByText(NEW_LINE);
      await waitFor(() => expect(requestsWithMethod(fetchStub, 'PATCH').length).toBeGreaterThan(0));

      // When: the reader opens another run, then the save answers
      page.openAt(`?run=${V2_OTHER_REPORT_RUN_ID}`);
      await screen.findByRole('link', { name: 'View the current results' });
      updates.release();

      // Then
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(page.navigation.replace).not.toHaveBeenCalled();
    });

    test('given a re-run refused after the page was opened again then the open page shows the refusal', async () => {
      // Given
      const user = userEvent.setup();
      const rerunAnswer = holdAnswer();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          rerun: async () => {
            await rerunAnswer.released;
            return jsonResponse(v2ErrorBody('The simulation service is unavailable.'), 503);
          },
        }),
      });
      const first = renderPage();
      await rerunFromNotice(user);

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient });
      await screen.findByText(OLD_LINE);
      rerunAnswer.release();

      // Then
      const failure = await screen.findByRole('alert');
      expect(failure).toHaveTextContent('The simulation service is unavailable.');
    });

    test('given a first run calculating then going back to the saved report from another run shows its progress again', async () => {
      // Given: the owner's saved report with no current run, whose first run calculates
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          readByRun: { [NEW_RUN_ID]: pendingNewReport, [V2_REPORT_RUN_ID]: outOfDateReport },
          rerun: pendingNewReport,
        }),
      });
      const page = renderPage();
      await screen.findByText('Calculating the results for California');

      // When: the reader opens another run, then the saved report again
      page.openAt(`?run=${V2_REPORT_RUN_ID}`);
      await screen.findByText(OLD_LINE);
      page.openAt('');

      // Then
      expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
      expect(
        screen.queryByRole('status', { name: 'Starting the calculation' })
      ).not.toBeInTheDocument();
    });

    test("given the owner's saved report read again after a save fails then the page keeps it, with no failure", async () => {
      // Given: the saved report reads once, and every later read fails
      const user = userEvent.setup();
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          rerun: succeededNewReport,
          failReadsAfter: 1,
        }),
      });
      renderPage();

      // When: the re-run's save reads the saved report again
      await rerunFromNotice(user);
      await screen.findByText(NEW_LINE);
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // Then
      expect(
        screen.queryByText('Could not check whether this saved report is yours')
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    test("given a closed page's first-run request refused after the page opened again started its own then the refusal doesn't show, nor is it kept", async () => {
      // Given: the first request is answered late, with a refusal; later ones start the run
      const firstAnswer = holdAnswer();
      let rerunCalls = 0;
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: async () => {
            if (rerunCalls++ === 0) {
              await firstAnswer.released;
              return jsonResponse(v2ErrorBody('The simulation service is unavailable.'), 503);
            }
            return pendingNewReport();
          },
        }),
      });
      const first = renderPage();
      await waitFor(() => expect(posts(fetchStub)).toHaveLength(1));

      // When: the page is opened again, starts its own request, and then the first is refused
      first.unmount();
      const second = renderPage({ queryClient: first.queryClient });
      await screen.findByText('Calculating the results for California');
      firstAnswer.release();
      newRunRead = succeededNewReport;

      // Then
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      // When
      second.unmount();
      renderPage({ queryClient: first.queryClient });

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    }, 10_000);

    test('given a first run whose save failed then going back to the saved report from another run shows it again and saves it', async () => {
      // Given: the first run joins a run that succeeded, and its first save fails
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          readByRun: { [NEW_RUN_ID]: succeededNewReport, [V2_REPORT_RUN_ID]: outOfDateReport },
          rerun: succeededNewReport,
          failUpdates: 1,
        }),
      });
      const page = renderPage();
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not save these results to the report'
      );

      // When: the reader opens another run, then the saved report again
      page.openAt(`?run=${V2_REPORT_RUN_ID}`);
      await screen.findByText(OLD_LINE);
      page.openAt('');

      // Then: the run is joined again, shown and saved
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      expect(
        screen.queryByRole('status', { name: 'Starting the calculation' })
      ).not.toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    });

    test("given a budget window's first run that succeeds then its years read at the run are not called an earlier run's", async () => {
      // Given: the first run has calculated 2026; reads of its other years are held
      const otherYears = holdAnswer();
      const firstRunRunning = () =>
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
      let firstRunRead: () => ReturnType<typeof v2BudgetWindowReport> = firstRunRunning;
      const routes = windowRoutes({
        currentRunId: null,
        readByRun: { [NEW_WINDOW_RUN_ID]: () => firstRunRead() },
        rerun: firstRunRunning,
      });
      const windowRead = routes[reportPath(V2_BUDGET_WINDOW_REPORT_ID)];
      routes[reportPath(V2_BUDGET_WINDOW_REPORT_ID)] = async (url, request) => {
        const year = url.searchParams.get('year');
        if (year && year !== '2026') {
          await otherYears.released;
        }
        return windowRead(url, request);
      };
      const fetchStub = stubPublicApiFetch({ ...baseRoutes, ...routes });
      renderPage({ link: WINDOW_ROW_ID });
      await screen.findByText(`Calculating on ${NEW_VERSIONS_TEXT}`);

      // When: the run succeeds, and its years are read at it
      firstRunRead = newWindow;
      await screen.findByText('Loading the new results', {}, FOLLOW_TIMEOUT);

      // Then
      expect(screen.queryByText(/^Recalculating on/)).not.toBeInTheDocument();
      expect(screen.queryByText(/from the earlier run/)).not.toBeInTheDocument();
      otherYears.release();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, WINDOW_ROW_ID)).toEqual([
          { current_run_id: NEW_WINDOW_RUN_ID, validation: null },
        ])
      );
    }, 10_000);

    test('given the reader changes tab while the new run is being saved then the save drops ?run= and keeps the tab', async () => {
      // Given: a re-run that succeeds at once, whose save is held
      const user = userEvent.setup();
      const updates = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          rerun: succeededNewReport,
          holdUpdates: updates,
        }),
      });
      const page = renderPage({ search: `?run=${V2_REPORT_RUN_ID}` });
      await rerunFromNotice(user);
      await screen.findByText(NEW_LINE);
      await waitFor(() => expect(requestsWithMethod(fetchStub, 'PATCH').length).toBeGreaterThan(0));

      // When: the reader changes tab, then the save answers
      page.openAt(`?run=${V2_REPORT_RUN_ID}&tab=economy`);
      updates.release();

      // Then
      await waitFor(() =>
        expect(page.navigation.replace).toHaveBeenCalledWith(`/us/report/${ROW_ID}?tab=economy`)
      );
    });
  });

  describe('a reader of a shared link', () => {
    test("given someone else's saved report on an older version then its results show with no out-of-date notice and no re-run", async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({ currentRead: outOfDateReport, owner: false }),
      });

      // When
      renderPage();

      // Then
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      await waitFor(() =>
        expect(requestsTo(fetchStub, savedReportPath(ROW_ID)).length).toBeGreaterThan(0)
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();
    });

    test("given a reader of someone else's report then they compare two runs, and nothing is written and the address doesn't change", async () => {
      // Given
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          owner: false,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          runs: () => runList([newRun(), v2EconomyRun()]),
        }),
      });
      const { navigation } = renderPage({ search: `?tab=${RUN_HISTORY_TAB}` });
      const history = await findHistoryTable();
      await waitFor(() =>
        expect(
          within(history)
            .getAllByRole('checkbox')
            .every((box) => !box.hasAttribute('disabled'))
        ).toBe(true)
      );
      const pushesBefore = navigation.push.mock.calls.length;
      const replacesBefore = navigation.replace.mock.calls.length;

      // When
      for (const box of within(history).getAllByRole('checkbox')) {
        await user.click(box);
      }

      // Then
      expect(screen.getByRole('heading', { name: 'Comparing 2 versions' })).toBeInTheDocument();
      expect(screen.getAllByRole('list', { name: 'Versions' }).length).toBeGreaterThan(0);
      expect(requestsWithMethod(fetchStub, 'POST')).toEqual([]);
      expect(requestsWithMethod(fetchStub, 'PATCH')).toEqual([]);
      expect(navigation.push).toHaveBeenCalledTimes(pushesBefore);
      expect(navigation.replace).toHaveBeenCalledTimes(replacesBefore);
    });

    test("given an admin reading someone else's saved report on the current versions then no recalculation is offered", async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        '/v2/me': adminMe,
        ...reportRoutes({ currentRead: () => v2EconomyReport(), owner: false }),
      });

      // When
      renderPage({ auth: signedInAuthValue() });

      // Then
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      await waitFor(() => expect(requestsTo(fetchStub, '/v2/me').length).toBeGreaterThan(0));
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(
        screen.queryByRole('button', { name: 'Re-run on the same version' })
      ).not.toBeInTheDocument();
    });

    test("given someone else's saved report with no current run then a signed-out reader's page asks once to join its first run, shows its progress and then its results, and leaves the saved report's current run alone", async () => {
      // Given: a first run that calculates, then succeeds
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          owner: false,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
      });

      // When
      renderPage();

      // Then: one request, through the app's server route, which joins a run
      // rather than forcing a new one
      expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
      expect(screen.queryByText('Not calculated yet')).not.toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
      const [firstRunRequest] = requestsWithMethod(fetchStub, 'POST');
      const firstRunUrl = new URL(firstRunRequest.url);
      expect(firstRunUrl.pathname).toBe(
        `${PUBLIC_API_ROUTE_PREFIX}${runsPath(V2_ECONOMY_REPORT_ID)}`
      );
      expect(firstRunUrl.searchParams.get('country_id')).toBe('us');
      expect(await firstRunRequest.clone().json()).toEqual({ force: false, include_cliffs: false });

      // When
      newRunRead = succeededNewReport;

      // Then: its results show, and nothing changes the saved report
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(requestsWithMethod(fetchStub, 'PATCH')).toEqual([]);
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });

    test("given someone else's saved report with no current run then the reader's page asks for no run until the look-up of the reader's own saved report has answered", async () => {
      // Given: the look-up of the reader's own user-report association waits for an answer
      const lookup = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          owner: false,
          readByRun: { [NEW_RUN_ID]: pendingNewReport },
          rerun: pendingNewReport,
        }),
        [savedReportPath(ROW_ID)]: async () => {
          await lookup.released;
          return errorResponse(404, 'Not found');
        },
      });
      renderPage();
      await waitFor(() =>
        expect(requestsTo(fetchStub, savedReportPath(ROW_ID)).length).toBeGreaterThan(0)
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(screen.getByRole('status', { name: 'Loading report' })).toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([]);

      // When
      lookup.release();

      // Then
      expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });

    test("given the look-up of the reader's own saved report fails once and its retry waits for the tab to be focused then the reader's page asks for no run until the look-up has answered", async () => {
      // Given: a tab in the background, where the look-up's first attempt
      // fails, so its one retry waits until the tab is focused
      focusManager.setFocused(false);
      let lookupAnswers = 0;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          owner: false,
          readByRun: { [NEW_RUN_ID]: pendingNewReport },
          rerun: pendingNewReport,
        }),
        [savedReportPath(ROW_ID)]: () => {
          lookupAnswers += 1;
          return lookupAnswers === 1
            ? errorResponse(503, 'The database is unavailable.')
            : errorResponse(404, 'Not found');
        },
      });
      renderPage();
      await waitFor(() => expect(lookupAnswers).toBe(1));
      // Longer than the retry's one-second delay, after which it waits for
      // focus; the page updates as the retry pauses
      await act(() => new Promise((resolve) => setTimeout(resolve, 1500)));
      expect(lookupAnswers).toBe(1);
      expect(screen.getByRole('status', { name: 'Loading report' })).toBeInTheDocument();
      expect(posts(fetchStub)).toEqual([]);

      // When
      act(() => focusManager.setFocused(true));

      // Then
      expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
      expect(lookupAnswers).toBe(2);
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });

    test("given someone else's saved report with no current run whose first run fails then the reader sees the run's error, with a Try again that reloads the page", async () => {
      // Given: the first run starts, then fails
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          owner: false,
          readByRun: { [NEW_RUN_ID]: failedNewReport },
          rerun: pendingNewReport,
        }),
      });

      // When
      renderPage();

      // Then: the error has no retry of its own, so its Try again reloads
      // the page, which asks for the first run again
      expect(
        await screen.findByRole('button', { name: 'Try again' }, FOLLOW_TIMEOUT)
      ).toBeInTheDocument();
      expect(vi.mocked(ReportCalculationError).mock.lastCall?.[0].onRetry).toBeUndefined();
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });

    test("given someone else's saved report with no current run whose first run can't be started then the reader sees the error, with a Try again that reloads the page", async () => {
      // Given: API v2 refuses the first-run request
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          owner: false,
          rerun: () => jsonResponse(v2ErrorBody('The simulation service is unavailable.'), 503),
        }),
      });

      // When
      renderPage();

      // Then: the error has no retry of its own, so its Try again reloads
      // the page, which asks for the first run again
      expect(await screen.findByText(/The simulation service is unavailable./)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
      expect(vi.mocked(ReportCalculationError).mock.lastCall?.[0].onRetry).toBeUndefined();
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
    });
  });

  describe('a report saved only in this browser', () => {
    const browserStore = new LocalStorageFlagshipReportStore();
    const saveInBrowser = (reportRunId: string) =>
      browserStore.create({
        countryId: 'us',
        apiReportId: null,
        reportId: V2_ECONOMY_REPORT_ID,
        reportRunId,
        title: 'Larger Child Tax Credit',
        sourceNote: null,
        year: '2026',
      });

    test("when the owner re-runs it then this browser's record and the link name the new run", async () => {
      // Given
      const user = userEvent.setup();
      await saveInBrowser(V2_REPORT_RUN_ID);
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          rerun: succeededNewReport,
        }),
      });
      const { navigation } = renderPage({
        auth: null,
        link: V2_ECONOMY_REPORT_ID,
        search: `?run=${V2_REPORT_RUN_ID}`,
      });

      // When
      await rerunFromNotice(user);

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      await waitFor(() =>
        expect(navigation.replace).toHaveBeenCalledWith(
          `/us/report/${V2_ECONOMY_REPORT_ID}?run=${NEW_RUN_ID}`
        )
      );
      expect(
        (await browserStore.findByReportId(V2_ECONOMY_REPORT_ID, NEW_RUN_ID))?.reportRunId
      ).toBe(NEW_RUN_ID);
    });

    test('given a link to a report this browser has no record of then it shows with no out-of-date notice and no re-run', async () => {
      // Given
      stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({ currentRead: outOfDateReport }),
      });

      // When
      renderPage({ auth: null, link: V2_ECONOMY_REPORT_ID, search: `?run=${V2_REPORT_RUN_ID}` });

      // Then
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();
    });

    test('given a link naming no run, to a report with no run this browser has no record of, then its first run is asked for once, and its progress and then its results show at the same link', async () => {
      // Given: API v2 lists no run of the report, and its first run calculates, then succeeds
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...baseRoutes,
        ...reportRoutes({
          currentRunId: null,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: pendingNewReport,
        }),
      });

      // When
      const { navigation } = renderPage({ auth: null, link: V2_ECONOMY_REPORT_ID });

      // Then: no saved report is named
      expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
      expect(screen.queryByText(NOT_RUN_MESSAGE)).not.toBeInTheDocument();
      expect(screen.queryByText(/saved report/)).not.toBeInTheDocument();
      const [firstRunRequest] = requestsWithMethod(fetchStub, 'POST');
      expect(await firstRunRequest.clone().json()).toEqual({ force: false, include_cliffs: false });

      // When
      newRunRead = succeededNewReport;

      // Then: the link stays as it is, with no run named in it
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(posts(fetchStub)).toEqual([runsPath(V2_ECONOMY_REPORT_ID)]);
      expect(navigation.replace).not.toHaveBeenCalled();
      expect(navigation.push).not.toHaveBeenCalled();
    });
  });
});
