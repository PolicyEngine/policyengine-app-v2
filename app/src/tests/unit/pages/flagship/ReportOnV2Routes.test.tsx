import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { v2ReportRunsQueryKey } from '@/hooks/useV2ReportRuns';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { saveReportMeta } from '@/libs/flagship/runReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  holdFirstRequest,
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { STANDARD_DEDUCTION_JOINT } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_LEGACY_REPORT_NUMBER,
  V2_OTHER_REPORT_RUN_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  V2_SAVED_BASELINE_POLICY_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2BudgetWindowYear,
  v2DuplicateConstituencyReport,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2RunningEconomyReport,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { ASSOCIATION_IDS, LEGACY_IDS, sharedReportItem } from '@/tests/fixtures/api/v2UserMocks';
import { saveComparedReform } from '@/tests/fixtures/hooks/comparedReformMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  CPI_U_GROWTH,
  CPI_U_GROWTH_WIRE,
} from '@/tests/fixtures/libs/flagship/reportGrowthSettingsMocks';
import {
  budgetWindowPageRoutes,
  catalogWithCtc,
  CTC_AMOUNT,
  LEGACY_LOOKUP_PATH,
  reportPath,
  sharedReportPath,
  V2_REFORM_POLICY,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';
import { incompleteSocietyWideResults } from '@/tests/fixtures/pages/reportOutputMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The v1 report view starts its calculation through the orchestrator, which these tests leave out. */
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

vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

interface RenderPageOptions {
  /** The URL's query string, as `atRun` writes it. */
  search?: string;
  navigation?: { push: () => void; replace: () => void; back: () => void };
  /** The session; without one, sign-in is off and reports are saved only in this browser. */
  auth?: AuthContextValue;
  /** The page's query cache, for a test that reads a query's state; a new one by default. */
  queryClient?: QueryClient;
}

const newQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function renderPage(
  link: string,
  {
    search = '',
    navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
    auth,
    queryClient = newQueryClient(),
  }: RenderPageOptions = {}
) {
  const page = (
    <QueryClientProvider client={queryClient}>
      <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
        <NavigationProvider value={navigation}>
          <FlagshipReportPage userReportId={link} />
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
  render(auth ? <AuthTestProvider value={auth}>{page}</AuthTestProvider> : page);
  return navigation;
}

/**
 * A report link's query string naming its run, as a report saved only in
 * this browser has it, with any other parameters (`&tab=…`) after it.
 */
const atRun = (runId: string, otherParameters = '') => `?run=${runId}${otherParameters}`;

/** The path of a report's runs, as API v2 lists them. */
const runsPath = (reportId: string) => `${reportPath(reportId)}/runs`;

/**
 * Checks that the report's runs were listed `count` times in all, once the
 * page has read them for its run history. The page reads them for its run
 * history only once the report has been read, after any look-up of the
 * newest run, so no other listing follows.
 */
async function expectRunListings(
  fetchStub: ReturnType<typeof stubPublicApiFetch>,
  queryClient: QueryClient,
  reportId: string,
  count: number
) {
  await waitFor(() =>
    expect(queryClient.getQueryState(v2ReportRunsQueryKey('us', reportId))?.status).toBe('success')
  );
  expect(requestsTo(fetchStub, runsPath(reportId))).toHaveLength(count);
}

/** API v2's answer listing a report's runs, newest first, whatever their status. */
const runListEnvelope = (
  reportId: string,
  kind: 'economy' | 'budget_window' | 'household',
  items: Array<ReturnType<typeof v2EconomyRun> | ReturnType<typeof v2BudgetWindowRun>>
) => ({
  status: 'ok',
  message: null,
  result: {
    report_id: reportId,
    kind,
    items,
    current_versions: {
      country_package_version: v2EconomyRun().country_package_version,
      policyengine_version: v2EconomyRun().policyengine_version,
    },
  },
});

describe('FlagshipReportPage on the v2 report routes', () => {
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

  test("given a v2 report's link then its results show, read from the report", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID)).length).toBeGreaterThan(0);
    expect(requestsTo(fetchStub, `/us/report/${V2_ECONOMY_REPORT_ID}`)).toHaveLength(0);
  });

  test('given a report saved only in this browser then its link reads the report at the run it names', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      [runsPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(runListEnvelope(V2_ECONOMY_REPORT_ID, 'economy', [v2EconomyRun()])),
    });

    const queryClient = newQueryClient();

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID), queryClient });

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    const reads = requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID));
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.map((url) => url.searchParams.get('run_id'))).toEqual(
      reads.map(() => V2_REPORT_RUN_ID)
    );
    // The one listing of its runs is the run history's: the link looked up no newest run
    await expectRunListings(fetchStub, queryClient, V2_ECONOMY_REPORT_ID, 1);
  });

  test("given a report's own link naming no run then it shows the report's newest run, whatever its status", async () => {
    // Given: the newest run is still running; an older one succeeded
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [runsPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          runListEnvelope(V2_ECONOMY_REPORT_ID, 'economy', [
            v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID, status: 'running', completed_at: null }),
            v2EconomyRun(),
          ])
        ),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2RunningEconomyReport({
              run: v2EconomyRun({
                id: V2_OTHER_REPORT_RUN_ID,
                status: 'running',
                completed_at: null,
              }),
            })
          )
        ),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then: the newest run's progress shows, and every read of the report names that run
    expect(await screen.findByText(/^Calculating the results for/)).toBeInTheDocument();
    const reads = requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID));
    expect(reads.map((url) => url.searchParams.get('run_id'))).toEqual(
      reads.map(() => V2_OTHER_REPORT_RUN_ID)
    );
    expect(screen.queryByText('Report not found')).not.toBeInTheDocument();
  });

  test("given a report's own link naming no run, of a report with no run, then its first run is asked for once, and the report is read only at that run", async () => {
    // Given: API v2 lists no run of the report; the first run, once asked for, is running
    const firstRun = v2EconomyRun({
      id: V2_OTHER_REPORT_RUN_ID,
      status: 'running',
      completed_at: null,
    });
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [runsPath(V2_ECONOMY_REPORT_ID)]: (_url, request) =>
        request.method === 'POST'
          ? jsonResponse(v2ItemEnvelope(v2RunningEconomyReport({ run: firstRun })), 201)
          : jsonResponse(runListEnvelope(V2_ECONOMY_REPORT_ID, 'economy', [])),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2RunningEconomyReport({ run: firstRun }))),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then: the first run's progress shows, from the request's answer
    expect(await screen.findByText(/^Calculating the results for/)).toBeInTheDocument();
    expect(screen.queryByText('Not calculated yet')).not.toBeInTheDocument();
    const firstRunRequests = fetchStub.mock.calls
      .map(([input]) => input)
      .filter((input): input is Request => input instanceof Request && input.method === 'POST');
    expect(firstRunRequests.map((request) => publicApiPathOf(new URL(request.url)))).toEqual([
      runsPath(V2_ECONOMY_REPORT_ID),
    ]);

    // Then: the page follows it, and every read of the report names that run
    await waitFor(
      () =>
        expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID)).length).toBeGreaterThan(0),
      { timeout: 6000 }
    );
    const reads = requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID));
    expect(reads.map((url) => url.searchParams.get('run_id'))).toEqual(
      reads.map(() => V2_OTHER_REPORT_RUN_ID)
    );
  });

  test("given a report's own link naming no run, of no report, then it says the report is not found, and reads nothing else", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [runsPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ErrorBody('Report not found'), 404),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then: the answer listing its runs said so
    expect(await screen.findByText('Report not found')).toBeInTheDocument();
    expect(requestsTo(fetchStub, runsPath(V2_ECONOMY_REPORT_ID)).length).toBeGreaterThan(0);
    expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID))).toHaveLength(0);
    expect(screen.queryByRole('tab', { name: 'Validation' })).not.toBeInTheDocument();
  });

  test("given a household report's own link naming no run, with no run yet, then the household report page says it has not been calculated", async () => {
    // Given: a household report, with no run yet
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [runsPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(runListEnvelope(V2_ECONOMY_REPORT_ID, 'household', [])),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    expect(
      await screen.findByText(
        'This report has not been calculated yet, on this or any earlier model version.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText('Report not found')).not.toBeInTheDocument();
  });

  test("given a report's own link naming no run whose runs can't be read then trying again reads them again", async () => {
    // Given: the first read of the runs is refused, the next answers
    let runsAnswer = () => jsonResponse(v2ErrorBody('Unprocessable'), 422);
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [runsPath(V2_ECONOMY_REPORT_ID)]: () => runsAnswer(),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });
    const queryClient = newQueryClient();
    renderPage(V2_ECONOMY_REPORT_ID, { queryClient });
    expect(await screen.findByText('Could not load the report')).toBeInTheDocument();

    // When
    runsAnswer = () =>
      jsonResponse(runListEnvelope(V2_ECONOMY_REPORT_ID, 'economy', [v2EconomyRun()]));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    // Two look-ups of the newest run (refused, then tried again), and the run history's listing
    await expectRunListings(fetchStub, queryClient, V2_ECONOMY_REPORT_ID, 3);
  });

  test("given two browser records of one report then its link's run picks the record of that run", async () => {
    // Given: this browser ran the report twice, the newer record of another run
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });
    const browserStore = new LocalStorageFlagshipReportStore('v2');
    const recordOf = (title: string, reportRunId: string) =>
      browserStore.create({
        countryId: 'us',
        apiReportId: null,
        reportId: V2_ECONOMY_REPORT_ID,
        reportRunId,
        title,
        sourceNote: null,
        year: '2026',
      });
    await recordOf('First run', V2_REPORT_RUN_ID);
    await recordOf('Second run', V2_OTHER_REPORT_RUN_ID);

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    expect(await screen.findByRole('heading', { level: 1, name: 'First run' })).toBeInTheDocument();
  });

  test("given a report saved only in this browser opened at another run then its Run history tab links the record's run by its report's ID and ?run=", async () => {
    // Given: this browser's record is of the older run; API v2 lists a newer run, which the link names
    const newerRun = v2EconomyRun({
      id: V2_OTHER_REPORT_RUN_ID,
      created_at: '2026-11-26T12:00:00Z',
    });
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: (url) =>
        jsonResponse(
          v2ItemEnvelope(
            url.searchParams.get('run_id') === V2_OTHER_REPORT_RUN_ID
              ? v2EconomyReport({ run: newerRun })
              : v2EconomyReport()
          )
        ),
      [runsPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(runListEnvelope(V2_ECONOMY_REPORT_ID, 'economy', [newerRun, v2EconomyRun()])),
    });
    await new LocalStorageFlagshipReportStore('v2').create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
      title: 'Browser report',
      sourceNote: null,
      year: '2026',
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_OTHER_REPORT_RUN_ID, '&tab=runs') });

    // Then: a link without ?run= would open the newest run, the one shown
    const history = await screen.findByRole('table', { name: 'Run history' });
    expect(
      within(history)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual([`/us/report/${V2_ECONOMY_REPORT_ID}?run=${V2_REPORT_RUN_ID}`]);
  });

  test('given a v2 report still running then its run shows, with the region', async () => {
    // Given
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2RunningEconomyReport())),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
  });

  test("given a v2 report whose run failed then the run's message shows", async () => {
    // Given
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              status: 'failed',
              result: null,
              run: v2EconomyRun({
                status: 'failed',
                error_message: 'The policy changes an unknown parameter',
              }),
            })
          )
        ),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    expect(await screen.findByText(/The policy changes an unknown parameter/)).toBeInTheDocument();
  });

  /** The page's cover, once it is headed by the browser's name for the report, over another element. */
  async function coverAbove(element: HTMLElement) {
    const title = await screen.findByRole('heading', { level: 1, name: 'Browser report' });
    const cover = screen.getByRole('banner');
    expect(cover).toContainElement(title);
    expect(cover.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    return cover;
  }

  /** This browser's record of the report, which names it. */
  const saveBrowserReport = () =>
    new LocalStorageFlagshipReportStore('v2').create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
      title: 'Browser report',
      sourceNote: null,
      year: '2026',
    });

  test('given a calculating society-wide report then its cover shows above the progress', async () => {
    // Given
    await saveBrowserReport();
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2RunningEconomyReport())),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then: it names the place, the year and the version, and no day it was calculated
    const cover = await coverAbove(
      await screen.findByText('Calculating the results for California')
    );
    expect(cover).toHaveTextContent('California · 2026 · policyengine.py v. 4.18.11');
    expect(cover).not.toHaveTextContent('Calculated');
  });

  test('given a society-wide report still being read then its cover names no place, which is not known yet', async () => {
    // Given
    await saveBrowserReport();
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => new Promise<Response>(() => {}),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    const cover = await coverAbove(await screen.findByText('Loading report…'));
    expect(cover).not.toHaveTextContent('Nationwide');
  });

  test('given a failed society-wide report then its cover shows above the failure', async () => {
    // Given
    await saveBrowserReport();
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              status: 'failed',
              result: null,
              run: v2EconomyRun({
                status: 'failed',
                error_message: 'The policy changes an unknown parameter',
              }),
            })
          )
        ),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    const cover = await coverAbove(
      await screen.findByText(/The policy changes an unknown parameter/)
    );
    expect(cover).toHaveTextContent('California · 2026');
    expect(cover).not.toHaveTextContent('Calculated');
  });

  test('given a v2 report with no run then it says it has not been calculated, not that something went wrong', async () => {
    // Given: a report the one-time migration created, which no run has calculated
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(v2EconomyReport({ status: 'not_run', run: null, result: null }))
        ),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    expect(await screen.findByText('Not calculated yet')).toBeInTheDocument();
    expect(
      screen.getByText(
        'This report has not been calculated yet, on this or any earlier model version.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/Something went wrong/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /try again|run the report/i })
    ).not.toBeInTheDocument();
    // Nothing on the page submits a report for it either
    const submissions = fetchStub.mock.calls.filter(
      ([input]) => (input as Request).method === 'POST'
    );
    expect(submissions).toHaveLength(0);
  });

  test("given a nationwide v2 report then its district card promises no state's run", async () => {
    // Given: a nationwide US report, whose result holds no districts
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2EconomyReport({ region_code: 'us' }))),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then: v2 reports run no state for their districts, so the card says nothing of it
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.queryByText(/Each state.s districts come from a run/)).not.toBeInTheDocument();
  });

  test('given a link to no report then it says the report is not found', async () => {
    // Given
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ErrorBody('Report not found'), 404),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    expect(await screen.findByText('Report not found')).toBeInTheDocument();
  });

  test("given a saved report's link naming a v2 report then the owner's title shows on its results", async () => {
    // Given: a reader with an account (signed out, this browser's unauthenticated user)
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            sharedReportItem({
              report_id: V2_ECONOMY_REPORT_ID,
              current_run_id: V2_REPORT_RUN_ID,
              legacy_report_id: null,
            })
          )
        ),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    renderPage(ASSOCIATION_IDS.REPORT, { auth: makeAuthValue() });

    // Then
    expect(
      await screen.findByRole('heading', { level: 1, name: 'CTC to $3,600' })
    ).toBeInTheDocument();
    expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID)).length).toBeGreaterThan(0);
  });

  test('given a saved report not yet migrated then it opens through its v1 report', async () => {
    // Given: a reader with an account (signed out, this browser's unauthenticated user)
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(v2ItemEnvelope(sharedReportItem())),
    });

    // When
    renderPage(ASSOCIATION_IDS.REPORT, { auth: makeAuthValue() });

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, `/us/report/${LEGACY_IDS.REPORT}`).length).toBeGreaterThan(0)
    );
    expect(requestsTo(fetchStub, reportPath(ASSOCIATION_IDS.REPORT))).toHaveLength(0);
  });

  test("given a report compared with a saved reform then the changes card shows that reform's values between current law and the reform's", async () => {
    // Given: the saved reform raises the joint standard deduction, which the reform leaves
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [`/v2/policies/${V2_SAVED_BASELINE_POLICY_ID}`]: () =>
        jsonResponse(
          v2ItemEnvelope({
            ...V2_REFORM_POLICY,
            id: V2_SAVED_BASELINE_POLICY_ID,
            parameter_values: [
              {
                id: 'b0000000-0000-4000-8000-000000000002',
                parameter_id: 'c0000000-0000-4000-8000-000000000002',
                parameter_name: STANDARD_DEDUCTION_JOINT,
                value: 32000,
                start_date: '2026-01-01T00:00:00Z',
                end_date: null,
              },
            ],
          })
        ),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              baseline_simulation: v2Simulation({ policy_id: V2_SAVED_BASELINE_POLICY_ID }),
            })
          )
        ),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    const card = await screen.findByRole('region', { name: 'Policy changes' });
    await waitFor(() =>
      expect(
        within(card)
          .getAllByRole('columnheader')
          .map((heading) => heading.textContent)
      ).toEqual(['Change', 'Current law', 'Custom baseline policy', 'After', 'Start', 'End'])
    );
    const deductionRow = within(card).getByRole('row', { name: /Standard deduction \(joint\)/ });
    // Current law from the catalog; the reform sets none, so it reads current law too.
    expect(
      within(deductionRow)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['$30,000', '$32,000', '$30,000', 'Jan 1, 2026', 'No end date']);
  });

  test('given a v1 report number then the v1 report shows, and no v2 report is looked up', async () => {
    // Given
    const fetchStub = stubPublicApiFetch(V2_REPORT_PAGE_ROUTES);

    // When
    const navigation = renderPage(String(V2_LEGACY_REPORT_NUMBER));

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, `/us/report/${V2_LEGACY_REPORT_NUMBER}`).length).toBeGreaterThan(
        0
      )
    );
    expect(requestsTo(fetchStub, LEGACY_LOOKUP_PATH)).toHaveLength(0);
    expect(navigation.replace).not.toHaveBeenCalled();
  });
});

describe("FlagshipReportPage on the v2 routes, a budget window's report", () => {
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

  const windowReportPath = reportPath(V2_BUDGET_WINDOW_REPORT_ID);
  const windowRunsPath = `${windowReportPath}/runs`;
  /** This browser's record of the window at its run: its reader is the window's owner. */
  const saveWindowInBrowser = () =>
    new LocalStorageFlagshipReportStore('v2').create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_BUDGET_WINDOW_REPORT_ID,
      reportRunId: V2_BUDGET_WINDOW_RUN_ID,
      title: 'Larger Child Tax Credit',
      sourceNote: null,
      year: '2026',
      budgetWindowYears: 3,
    });
  /** The API paths of the POST requests the stub received: re-runs and submissions alike. */
  const rerunRequests = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
    fetchStub.mock.calls
      .map(([input]) => input as Request)
      .filter((request) => request.method === 'POST')
      .map((request) => publicApiPathOf(new URL(request.url)));
  /** Each year read, as [year, run ID]. */
  const yearReads = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
    [
      ...new Set(
        requestsTo(fetchStub, windowReportPath)
          .filter((url) => url.searchParams.has('year'))
          .map((url) =>
            JSON.stringify([url.searchParams.get('year'), url.searchParams.get('run_id')])
          )
      ),
    ].map((read) => JSON.parse(read));
  /** The POST /v2/reports bodies the stub received. */
  const submittedBodies = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
    Promise.all(
      fetchStub.mock.calls
        .map(([input]) => input as Request)
        .filter((request) => request.method === 'POST')
        .map((request) => request.clone().json())
    );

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

  test("given a budget window's report then its first year's full results show, read for that year at the window's run, and nothing is submitted", async () => {
    // Given
    const fetchStub = stubPublicApiFetch(budgetWindowPageRoutes(() => v2BudgetWindowReport()));

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(V2_BUDGET_WINDOW_RUN_ID) });

    // Then: the All years view, once the first year is in; the years still running are not read
    expect(await screen.findByText('People gaining income')).toBeInTheDocument();
    expect(yearReads(fetchStub)).toEqual([['2026', V2_BUDGET_WINDOW_RUN_ID]]);
    expect(await submittedBodies(fetchStub)).toEqual([]);
  });

  test("given a budget window's report at a run then every read of the window names that run", async () => {
    // Given
    const fetchStub = stubPublicApiFetch(budgetWindowPageRoutes(v2FinishedBudgetWindowReport));

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(V2_BUDGET_WINDOW_RUN_ID) });

    // Then: the page's read and the budget-window views' reads alike
    expect(await screen.findByText('People gaining income')).toBeInTheDocument();
    const windowReads = requestsTo(fetchStub, windowReportPath).filter(
      (url) => !url.searchParams.has('year')
    );
    expect(windowReads.length).toBeGreaterThan(0);
    expect(windowReads.map((url) => url.searchParams.get('run_id'))).toEqual(
      windowReads.map(() => V2_BUDGET_WINDOW_RUN_ID)
    );
  });

  test("given a finished window then the All years view reads every year at the window's run", async () => {
    // Given
    const fetchStub = stubPublicApiFetch(budgetWindowPageRoutes(v2FinishedBudgetWindowReport));

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(V2_BUDGET_WINDOW_RUN_ID) });

    // Then
    await waitFor(() =>
      expect(yearReads(fetchStub).sort()).toEqual([
        ['2026', V2_BUDGET_WINDOW_RUN_ID],
        ['2027', V2_BUDGET_WINDOW_RUN_ID],
        ['2028', V2_BUDGET_WINDOW_RUN_ID],
      ])
    );
  });

  test("given a window still calculating its first year then that year's run shows, and nothing is read for it", async () => {
    // Given
    const fetchStub = stubPublicApiFetch(
      budgetWindowPageRoutes(() =>
        v2BudgetWindowReport({
          run: v2BudgetWindowRun({
            years: [
              v2BudgetWindowYear(2026, { status: 'running', completed_at: null }),
              v2BudgetWindowYear(2027, { status: 'pending', started_at: null, completed_at: null }),
              v2BudgetWindowYear(2028, { status: 'pending', started_at: null, completed_at: null }),
            ],
          }),
        })
      )
    );

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(V2_BUDGET_WINDOW_RUN_ID) });

    // Then
    expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
    expect(yearReads(fetchStub)).toEqual([]);
  });

  test("given the reader picks a year still calculating then that year's run shows, and nothing is read for it", async () => {
    // Given
    const user = userEvent.setup();
    const fetchStub = stubPublicApiFetch(budgetWindowPageRoutes(() => v2BudgetWindowReport()));
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, {
      search: atRun(V2_BUDGET_WINDOW_RUN_ID, '&tab=economy'),
    });

    // When
    await user.click(await screen.findByRole('tab', { name: /^2027,/ }));

    // Then
    expect(await screen.findByText('Calculating 2027')).toBeInTheDocument();
    expect(yearReads(fetchStub)).toEqual([['2026', V2_BUDGET_WINDOW_RUN_ID]]);
  });

  test('given a failed year then its error shows, and trying again re-runs the window by its ID', async () => {
    // Given
    const user = userEvent.setup();
    let windowRead = v2BudgetWindowReport({
      status: 'failed',
      run: v2BudgetWindowRun({
        status: 'failed',
        error_message: 'A year failed',
        years: [
          v2BudgetWindowYear(2026),
          v2BudgetWindowYear(2027, { status: 'failed', error_message: 'It failed' }),
          v2BudgetWindowYear(2028, { status: 'failed', error_message: null }),
        ],
      }),
    });
    await saveWindowInBrowser();
    const fetchStub = stubPublicApiFetch({
      ...budgetWindowPageRoutes(() => windowRead),
      [windowRunsPath]: (_url, request) => {
        if (request.method !== 'POST') {
          return jsonResponse(v2ErrorBody('Not found'), 404);
        }
        windowRead = windowStartedAgain();
        return jsonResponse(v2ItemEnvelope(windowRead), 201);
      },
    });
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, {
      search: atRun(V2_BUDGET_WINDOW_RUN_ID, '&tab=economy'),
    });
    await user.click(await screen.findByRole('tab', { name: /^2027,/ }));
    expect(await screen.findByText('Could not calculate 2027')).toBeInTheDocument();
    expect(screen.getByText('It failed')).toBeInTheDocument();

    // When
    await user.click(screen.getAllByRole('button', { name: 'Try again' })[0]);

    // Then: the whole window runs again by its ID, with the earlier years shown meanwhile
    expect(await screen.findByText(/^Recalculating on /)).toBeInTheDocument();
    expect(rerunRequests(fetchStub)).toEqual([windowRunsPath]);
    expect(await submittedBodies(fetchStub)).toEqual([{ force: false, include_cliffs: false }]);
  });

  test('given a window whose first year failed then trying again re-runs the window by its ID', async () => {
    // Given
    const user = userEvent.setup();
    let windowRead = v2BudgetWindowReport({
      status: 'failed',
      run: v2BudgetWindowRun({
        status: 'failed',
        error_message: 'The first year failed',
        years: [
          v2BudgetWindowYear(2026, { status: 'failed', error_message: 'The first year failed' }),
          v2BudgetWindowYear(2027, { status: 'failed', error_message: null }),
          v2BudgetWindowYear(2028, { status: 'failed', error_message: null }),
        ],
      }),
    });
    await saveWindowInBrowser();
    const fetchStub = stubPublicApiFetch({
      ...budgetWindowPageRoutes(() => windowRead),
      [windowRunsPath]: (_url, request) => {
        if (request.method !== 'POST') {
          return jsonResponse(v2ErrorBody('Not found'), 404);
        }
        windowRead = windowStartedAgain();
        return jsonResponse(v2ItemEnvelope(windowRead), 201);
      },
    });
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(V2_BUDGET_WINDOW_RUN_ID) });

    // When
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    // Then
    expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
    expect(rerunRequests(fetchStub)).toEqual([windowRunsPath]);
  });

  test("given the first year's result cannot be read then it says the report could not be loaded, and trying again reads it again", async () => {
    // Given
    const user = userEvent.setup();
    let yearReadsAnswered = 0;
    const routes = budgetWindowPageRoutes(() => v2BudgetWindowReport());
    stubPublicApiFetch({
      ...routes,
      [windowReportPath]: (url: URL) => {
        if (url.searchParams.has('year')) {
          yearReadsAnswered += 1;
          if (yearReadsAnswered === 1) {
            return jsonResponse(v2ErrorBody('Not found'), 404);
          }
        }
        return routes[windowReportPath](url);
      },
    });
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(V2_BUDGET_WINDOW_RUN_ID) });

    // When
    expect(await screen.findByText('Could not load the report')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(await screen.findByText('People gaining income')).toBeInTheDocument();
  });

  test('given a finished year whose result cannot be read then it says the year could not be loaded, not calculated', async () => {
    // Given
    const user = userEvent.setup();
    let readsOf2027 = 0;
    const routes = budgetWindowPageRoutes(v2FinishedBudgetWindowReport);
    stubPublicApiFetch({
      ...routes,
      [windowReportPath]: (url: URL) => {
        if (url.searchParams.get('year') === '2027') {
          readsOf2027 += 1;
          if (readsOf2027 === 1) {
            return jsonResponse(v2ErrorBody('Not found'), 404);
          }
        }
        return routes[windowReportPath](url);
      },
    });
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, {
      search: atRun(V2_BUDGET_WINDOW_RUN_ID, '&tab=economy'),
    });
    await waitFor(() => expect(readsOf2027).toBe(1));

    // When
    await user.click(await screen.findByRole('tab', { name: /^2027,/ }));

    // Then
    expect(await screen.findByText('Could not load 2027')).toBeInTheDocument();
    expect(screen.queryByText('Could not calculate 2027')).not.toBeInTheDocument();
  });

  test('given a window whose first year failed for a reason trying again cannot fix then it offers no Try again', async () => {
    // Given
    const refused = 'Economy failed (422): The reform sets a parameter the model does not have';
    stubPublicApiFetch(
      budgetWindowPageRoutes(() =>
        v2BudgetWindowReport({
          status: 'failed',
          run: v2BudgetWindowRun({
            status: 'failed',
            error_message: refused,
            years: [
              v2BudgetWindowYear(2026, { status: 'failed', error_message: refused }),
              v2BudgetWindowYear(2027, { status: 'failed', error_message: null }),
              v2BudgetWindowYear(2028, { status: 'failed', error_message: null }),
            ],
          }),
        })
      )
    );

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(V2_BUDGET_WINDOW_RUN_ID) });

    // Then
    expect(await screen.findByText('The reform could not be run')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  test('given a later year that failed for a reason trying again cannot fix then its error offers no Try again', async () => {
    // Given
    const user = userEvent.setup();
    const refused = 'Economy failed (422): The reform sets a parameter the model does not have';
    stubPublicApiFetch(
      budgetWindowPageRoutes(() =>
        v2BudgetWindowReport({
          status: 'failed',
          run: v2BudgetWindowRun({
            status: 'failed',
            error_message: refused,
            years: [
              v2BudgetWindowYear(2026),
              v2BudgetWindowYear(2027, { status: 'failed', error_message: refused }),
              v2BudgetWindowYear(2028, { status: 'failed', error_message: null }),
            ],
          }),
        })
      )
    );
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, {
      search: atRun(V2_BUDGET_WINDOW_RUN_ID, '&tab=economy'),
    });

    // When
    await user.click(await screen.findByRole('tab', { name: /^2027,/ }));

    // Then
    const yearError = (await screen.findByText('Could not calculate 2027')).closest(
      '[role="alert"]'
    ) as HTMLElement;
    expect(within(yearError).queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  test('given the reader picks a year waiting for a free slot then it says it waits, with no progress bar counting', async () => {
    // Given: 2028 has not started
    const user = userEvent.setup();
    stubPublicApiFetch(budgetWindowPageRoutes(() => v2BudgetWindowReport()));
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, {
      search: atRun(V2_BUDGET_WINDOW_RUN_ID, '&tab=economy'),
    });

    // When
    await user.click(await screen.findByRole('tab', { name: /^2028,/ }));

    // Then: no clock runs while it waits, so none counts the wait as calculation
    expect(
      await screen.findByRole('status', { name: 'Waiting to calculate 2028' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('progressbar', { name: /^Calculating 2028/ })
    ).not.toBeInTheDocument();
  });

  test("given a budget window's own link naming no run then it shows the window's newest run", async () => {
    // Given: the window's newest run waits to start; an older one is running
    const fetchStub = stubPublicApiFetch({
      ...budgetWindowPageRoutes(windowStartedAgain),
      [runsPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(
          runListEnvelope(V2_BUDGET_WINDOW_REPORT_ID, 'budget_window', [
            windowStartedAgain().run!,
            v2BudgetWindowRun(),
          ])
        ),
    });

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID);

    // Then: every read of the window names its newest run
    await waitFor(() => expect(requestsTo(fetchStub, windowReportPath).length).toBeGreaterThan(0));
    const reads = requestsTo(fetchStub, windowReportPath);
    expect(reads.map((url) => url.searchParams.get('run_id'))).toEqual(
      reads.map(() => NEW_WINDOW_RUN_ID)
    );
    expect(screen.queryByText('Report not found')).not.toBeInTheDocument();
  });

  test('given a budget window still calculating its first year then its cover names every year, as with results', async () => {
    // Given
    stubPublicApiFetch(budgetWindowPageRoutes(windowStartedAgain));

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(NEW_WINDOW_RUN_ID) });

    // Then
    await waitFor(() =>
      expect(screen.getByRole('banner')).toHaveTextContent('California · 2026–2028')
    );
    expect(screen.queryByText('People gaining income')).not.toBeInTheDocument();
  });

  test('given a budget window with no run then it says it has not been calculated', async () => {
    // Given
    stubPublicApiFetch(
      budgetWindowPageRoutes(() => v2BudgetWindowReport({ status: 'not_run', run: null }))
    );

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, { search: atRun(V2_BUDGET_WINDOW_RUN_ID) });

    // Then
    expect(await screen.findByText('Not calculated yet')).toBeInTheDocument();
  });
});

describe('FlagshipReportPage on the v2 routes, reports from elsewhere', () => {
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

  test('given a v2 report whose reform simulation runs current law then its results show', async () => {
    // Given
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              reform_simulation: v2Simulation({ id: '4f5a6b7c-8d9e-4fa0-b1c2-3d4e5f6a7b8c' }),
            })
          )
        ),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
  });
});

describe("FlagshipReportPage on the v2 report routes, the reform's changes", () => {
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

  test('given the reform policy still loading then the results show, and the Adjust panel waits for its changes', async () => {
    // Given: API v2 holds back the reform policy
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () => new Promise<Response>(() => undefined),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /open modify reform/i }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
  });

  /** A larger joint standard deduction, as the saved reform the report is compared with. */
  const savedBaselinePolicy = () =>
    jsonResponse(
      v2ItemEnvelope({
        ...V2_REFORM_POLICY,
        id: V2_SAVED_BASELINE_POLICY_ID,
        parameter_values: [
          {
            ...V2_REFORM_POLICY.parameter_values[0],
            parameter_id: 'c0000000-0000-4000-8000-000000000002',
            parameter_name: STANDARD_DEDUCTION_JOINT,
            value: 32000,
          },
        ],
      })
    );

  /** Opens a report compared with that reform, its policy answered by `baselinePolicy`. */
  function openReportComparedWith(baselinePolicy: RouteHandler) {
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      '/v2/model-catalog/parameters': catalogWithCtc,
      [`/v2/policies/${V2_SAVED_BASELINE_POLICY_ID}`]: baselinePolicy,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              baseline_simulation: v2Simulation({ policy_id: V2_SAVED_BASELINE_POLICY_ID }),
            })
          )
        ),
    });
    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });
  }

  /** Opens it as openReportComparedWith does, and renames it. */
  async function renameReportComparedWith(baselinePolicy: RouteHandler) {
    openReportComparedWith(baselinePolicy);
    await screen.findByRole('tab', { name: 'Validation' });
    await renameInAdjustPanel();
  }

  async function renameInAdjustPanel() {
    await userEvent.click(await screen.findByRole('button', { name: /open modify reform/i }));
    await screen.findByRole('button', { name: /^remove /i });
    await userEvent.type(screen.getByRole('textbox', { name: 'Reform name' }), ' again');
  }

  test('given the baseline policy still loading then neither a recompute nor Build drops the comparison', async () => {
    // Given: API v2 holds back the baseline policy
    const held = holdFirstRequest({ first: savedBaselinePolicy, later: savedBaselinePolicy });

    // When
    await renameReportComparedWith(held.handler);

    // Then
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
    expect(screen.queryByText(/could not be loaded/i)).not.toBeInTheDocument();

    // When: its values arrive, and the panel starts again with them
    held.release();
    await screen.findByText('Compared with Custom baseline policy');
    await renameInAdjustPanel();

    // Then
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeEnabled();
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeEnabled();
  });

  test('given a named comparison whose policy cannot be read then a recompute stays off and the page offers to try again', async () => {
    // Given: this browser's record of the run names the comparison
    saveReportMeta(V2_ECONOMY_REPORT_ID, {
      title: 'Larger credit',
      sourceNote: '',
      createdAt: '2026-12-01T12:00:00.000Z',
      baseline: { reformId: 'rf-plan-b', policyId: V2_SAVED_BASELINE_POLICY_ID, label: 'Plan B' },
    });

    // When
    await renameReportComparedWith(() => jsonResponse(v2ErrorBody('Unavailable'), 503));

    // Then
    expect(await screen.findByText('Could not load the baseline policy')).toBeInTheDocument();
    expect(screen.getByText('Compared with Plan B')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(screen.getByText(/the baseline policy could not be loaded/i)).toBeInTheDocument();
  });

  test('given a comparison with a reform its reader archived then the page says so, and its changes only name it', async () => {
    // Given
    saveReportMeta(V2_ECONOMY_REPORT_ID, {
      title: 'Larger credit',
      sourceNote: '',
      createdAt: '2026-12-01T12:00:00.000Z',
      baseline: {
        reformId: saveComparedReform({ archived: true }),
        policyId: V2_SAVED_BASELINE_POLICY_ID,
        label: 'Plan B',
      },
    });

    // When
    openReportComparedWith(savedBaselinePolicy);

    // Then
    expect(await screen.findByText('Compared with Plan B (archived)')).toBeInTheDocument();
    expect(await screen.findByRole('columnheader', { name: 'Plan B' })).toBeInTheDocument();
  });

  test("given a saved report whose row keeps a copy of the changes then the page's changes come from the reform policy", async () => {
    // Given: the row's copy says $3,600; the reform policy the report ran sets $2,500
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            sharedReportItem({
              report_id: V2_ECONOMY_REPORT_ID,
              current_run_id: V2_REPORT_RUN_ID,
              legacy_report_id: null,
            })
          )
        ),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });
    renderPage(ASSOCIATION_IDS.REPORT, { auth: makeAuthValue() });
    await screen.findByRole('heading', { level: 1, name: 'CTC to $3,600' });

    // When
    await userEvent.click(await screen.findByRole('button', { name: /open modify reform/i }));

    // Then
    expect(await screen.findByDisplayValue('2500')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('3600')).not.toBeInTheDocument();
  });

  test("given a saved report that keeps its indexed change's growth settings then Edit in Build reopens the change as indexed", async () => {
    // Given: the row keeps how Build indexed the Child Tax Credit's amount
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            sharedReportItem({
              report_id: V2_ECONOMY_REPORT_ID,
              current_run_id: V2_REPORT_RUN_ID,
              legacy_report_id: null,
              provisions: [{ path: CTC_AMOUNT, ...CPI_U_GROWTH_WIRE }],
            })
          )
        ),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });
    clearDraftReform();
    renderPage(ASSOCIATION_IDS.REPORT, { auth: makeAuthValue() });
    // The cover shows before the results, so its title doesn't say they have loaded.
    await screen.findByRole('table', { name: 'Policy changes' });
    await userEvent.click(await screen.findByRole('button', { name: /open modify reform/i }));
    await screen.findByDisplayValue('2500');

    // When
    await userEvent.click(screen.getByRole('button', { name: /edit in build/i }));

    // Then
    expect(getDraftReform()?.provisions[0]).toMatchObject({ path: CTC_AMOUNT, ...CPI_U_GROWTH });
    clearDraftReform();
  });

  test.each(incompleteSocietyWideResults)(
    'given a successful run with incomplete output %j then the report shows the missing result error',
    async (result) => {
      stubPublicApiFetch({
        ...V2_REPORT_PAGE_ROUTES,
        [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
          jsonResponse(v2ItemEnvelope({ ...v2EconomyReport(), result })),
      });

      renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

      expect(await screen.findByText(/The report finished without a result/)).toBeInTheDocument();
    }
  );

  test('given a duplicate constituency code then the report shows the normalization error', async () => {
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2DuplicateConstituencyReport())),
    });

    renderPage(V2_ECONOMY_REPORT_ID, { search: atRun(V2_REPORT_RUN_ID) });

    expect(await screen.findByText(/Duplicate constituency_code: E14001063/)).toBeInTheDocument();
  });
});
