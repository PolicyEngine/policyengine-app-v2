import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { reportHouseholdRoutes } from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  pageResponse,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import { ARCHIVE_TEXT } from '@/tests/fixtures/hooks/useArchiveReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import { requestsWithMethod } from '@/tests/fixtures/pages/flagship/reportAutomaticRerunMocks';
import {
  reportPath,
  sharedReportPath,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: () => undefined,
}));

vi.mock('@/components/flagship/CalibrationMatches', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/CalibrationMatches')>()),
  useCalibrationMatches: () => null,
}));

vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

const SAVED_REPORTS_PATH = '/v2/user-reports';

/** Long enough for the page's other lookups, started together, to have been sent. */
const SETTLE_MS = 200;

function renderSignedIn(link: string, search = '') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AuthTestProvider value={signedInAuthValue()}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={link} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
  return queryClient;
}

describe('FlagshipReportPage on the v2 routes, signed in', () => {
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

  test("given a v2 report's own ID, which is no saved report's, then it says the report is not found and reads no report by that ID", async () => {
    // Given: the report exists, and no saved report has its ID
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      [SAVED_REPORTS_PATH]: () => pageResponse([]),
      [`${SAVED_REPORTS_PATH}/${V2_ECONOMY_REPORT_ID}`]: () => errorResponse(404, 'Not found'),
    });

    // When
    renderSignedIn(V2_ECONOMY_REPORT_ID, `?run=${V2_REPORT_RUN_ID}`);

    // Then: with an account a link is a saved report's ID, never a report's
    expect(await screen.findByText('Report not found')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID))).toHaveLength(0);
    expect(requestsTo(fetchStub, SAVED_REPORTS_PATH)).toHaveLength(0);
  });

  test("given a link to someone else's user-report association then the reader's user-report associations are listed once, to find their own copy, and the link's row is read only by its ID", async () => {
    // Given: the link is another user's user-report association naming an API v2 report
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
      [SAVED_REPORTS_PATH]: () => pageResponse([]),
      [`${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`]: () => errorResponse(404, 'Not found'),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then: a user-report association's ID is never a report's, so the
    // link's row is read by its ID only, and the reader's list is read
    // once: for Save to my reports, which looks there for their own copy
    // of the same report
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    await waitFor(() =>
      expect(
        requestsTo(fetchStub, `${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`).length
      ).toBeGreaterThan(0)
    );
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(requestsTo(fetchStub, SAVED_REPORTS_PATH)).toHaveLength(1);
  });

  test("given a saved report's link then its report is read at the saved report's current run", async () => {
    // Given
    const fetchStub = stubSavedReport(V2_REPORT_RUN_ID);

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(runsRead(fetchStub)).toEqual([V2_REPORT_RUN_ID]);
  });

  test("given a saved report's link naming another of its runs then that run is read, not the current one", async () => {
    // Given
    const fetchStub = stubSavedReport(V2_REPORT_RUN_ID);

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT, `?run=${V2_OTHER_REPORT_RUN_ID}`);

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(runsRead(fetchStub)).toEqual([V2_OTHER_REPORT_RUN_ID]);
  });

  test("given a saved report's link with an empty run then its report is read at the saved report's current run", async () => {
    // Given
    const fetchStub = stubSavedReport(V2_REPORT_RUN_ID);

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT, '?run=');

    // Then: an empty run names none
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(runsRead(fetchStub)).toEqual([V2_REPORT_RUN_ID]);
  });

  test("given someone else's saved report with no current run then a signed-in reader's page asks to join its first run and shows its progress, not that it has no results", async () => {
    // Given: a report migrated from API v1, not run since, whose first run, once asked for, is running
    const firstRunReport = () =>
      v2RunningEconomyReport({
        run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID, status: 'running', completed_at: null }),
      });
    const fetchStub = stubPublicApiFetch({
      ...stubbedSavedReportRoutes(null),
      [runsPath(V2_ECONOMY_REPORT_ID)]: firstRunRoute(firstRunReport),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(firstRunReport())),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then: one request, which joins a run rather than forcing a new one
    expect(await screen.findByText(/^Calculating the results for/)).toBeInTheDocument();
    expect(screen.queryByText('Not calculated yet')).not.toBeInTheDocument();
    expect(screen.queryByText(/on this or any earlier model version/)).not.toBeInTheDocument();
    const firstRunRequests = requestsWithMethod(fetchStub, 'POST');
    expect(firstRunRequests.map((request) => publicApiPathOf(new URL(request.url)))).toEqual([
      runsPath(V2_ECONOMY_REPORT_ID),
    ]);
    expect(await firstRunRequests[0].clone().json()).toEqual({
      force: false,
      include_cliffs: false,
    });
  });

  test('given its owner opens a saved report with no current run then its first run starts, and no validation snapshot is saved to it', async () => {
    // Given: the reader's own row, with no current run and no snapshot, and
    // a first run whose request is not answered yet
    const ownRow = reportItem({
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: null,
      legacy_report_id: null,
    });
    const rowPatches: unknown[] = [];
    const fetchStub = stubPublicApiFetch({
      ...stubbedSavedReportRoutes(null),
      [`${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`]: async (_url, request) => {
        if (request.method === 'PATCH') {
          const body = await request.clone().json();
          rowPatches.push(body);
          return itemResponse({ ...ownRow, ...body });
        }
        return itemResponse(ownRow);
      },
      // The households on its Household tab, read as its first run starts: none.
      ...reportHouseholdRoutes({ userReportId: ASSOCIATION_IDS.REPORT }),
      // Its runs, which give its kind: none yet. The first run's request
      // is not answered.
      [runsPath(V2_ECONOMY_REPORT_ID)]: (url, request) =>
        request.method === 'POST'
          ? new Promise<Response>(() => {})
          : firstRunRoute(() => ({ ...v2EconomyReport(), run: null }))(url, request),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then: its first run is starting; nothing is shown to validate, so the row is not changed
    expect(
      await screen.findByRole('status', { name: 'Starting the calculation' })
    ).toBeInTheDocument();
    await waitFor(() => expect(requestsWithMethod(fetchStub, 'POST')).toHaveLength(1));
    expect(publicApiPathOf(new URL(requestsWithMethod(fetchStub, 'POST')[0].url))).toEqual(
      runsPath(V2_ECONOMY_REPORT_ID)
    );
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(rowPatches).toEqual([]);
  });

  test("given someone else's saved report with no current run, which another reader has run, then a signed-in reader's page joins that run, shows its results and leaves the saved report's current run alone", async () => {
    // Given: a report migrated from API v1, not run since its owner saved
    // it, whose run another reader's request started and which has succeeded
    const fetchStub = stubPublicApiFetch({
      ...stubbedSavedReportRoutes(null),
      [runsPath(V2_ECONOMY_REPORT_ID)]: firstRunRoute(() => v2EconomyReport()),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then: the request joins the run, whose results show, from the
    // request's answer and any read of the report at that run
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(runsRead(fetchStub).filter((runId) => runId !== V2_REPORT_RUN_ID)).toEqual([]);
    expect(requestsWithMethod(fetchStub, 'POST')).toHaveLength(1);
    expect(requestsWithMethod(fetchStub, 'PATCH')).toEqual([]);
  });
});

describe('FlagshipReportPage on the v2 routes, signed in, archiving', () => {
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

  test('given its owner archives their report from its results, answering the question, then the row is archived, and the page says only that, with no way to bring it back', async () => {
    // Given: the reader's own row, with results
    const { archivePatches } = stubOwnSavedReport({ archived: false });
    const user = userEvent.setup();
    renderSignedIn(ASSOCIATION_IDS.REPORT);
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.queryByText(ARCHIVE_TEXT.OWNER_NOTICE)).not.toBeInTheDocument();

    // When
    await user.click(await screen.findByRole('button', { name: 'Archive' }));
    await answerArchiveQuestion(user, 'Archive');

    // Then
    expect(await screen.findByText(ARCHIVE_TEXT.OWNER_NOTICE)).toBeInTheDocument();
    expect(archivePatches).toEqual([{ archived: true }]);
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bring back' })).not.toBeInTheDocument();
  });

  test('given its owner opens the question while the report calculates then it stays open when the results arrive', async () => {
    // Given: the owner's row, whose current run is still running, and the
    // question open
    let reportNow: object = v2RunningEconomyReport({
      run: v2EconomyRun({ status: 'running', completed_at: null }),
    });
    stubOwnSavedReport({ archived: false, report: () => reportNow });
    const user = userEvent.setup();
    const queryClient = renderSignedIn(ASSOCIATION_IDS.REPORT);
    await user.click(await screen.findByRole('button', { name: 'Archive' }));
    expect(screen.getByRole('alertdialog', { name: ARCHIVE_TEXT.QUESTION })).toBeInTheDocument();

    // When: the run finishes, and the page reads it
    reportNow = v2EconomyReport();
    await queryClient.invalidateQueries();
    // Hidden from the accessibility tree while the question is open
    expect(
      await screen.findByRole('tab', { name: 'Validation', hidden: true })
    ).toBeInTheDocument();

    // Then
    expect(screen.getByRole('alertdialog', { name: ARCHIVE_TEXT.QUESTION })).toBeInTheDocument();
  });

  test('given its owner opens their archived report while it calculates then the notice shows under its title', async () => {
    // Given: the reader's own archived row, whose current run is still running
    stubOwnSavedReport({
      archived: true,
      report: v2RunningEconomyReport({
        run: v2EconomyRun({ status: 'running', completed_at: null }),
      }),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then
    expect(await screen.findByText(ARCHIVE_TEXT.OWNER_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Validation' })).not.toBeInTheDocument();
  });

  test('given its owner opens their archived report whose run failed then the notice shows with the run’s error', async () => {
    // Given: the reader's own archived row, whose current run failed
    stubOwnSavedReport({
      archived: true,
      report: v2EconomyReport({
        status: 'failed',
        result: null,
        run: v2EconomyRun({
          status: 'failed',
          error_message: 'The policy changes an unknown parameter',
        }),
      }),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then
    expect(await screen.findByText(/The policy changes an unknown parameter/)).toBeInTheDocument();
    expect(screen.getByText(ARCHIVE_TEXT.OWNER_NOTICE)).toBeInTheDocument();
  });

  test("given a reader opens someone else's archived report then it says its owner archived it, with no button", async () => {
    // Given: another user's archived row, with results
    stubPublicApiFetch({
      ...stubbedSavedReportRoutes(V2_REPORT_RUN_ID),
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            sharedReportItem({
              report_id: V2_ECONOMY_REPORT_ID,
              current_run_id: V2_REPORT_RUN_ID,
              legacy_report_id: null,
              archived: true,
            })
          )
        ),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(await screen.findByText(ARCHIVE_TEXT.READER_NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(ARCHIVE_TEXT.OWNER_NOTICE)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bring back' })).not.toBeInTheDocument();
  });

  test("given the reader's own saved report could not be read then an archived report says nothing about who archived it, as the reader may be its owner", async () => {
    // Given: the shared read says it is archived; both reads of the
    // reader's own saved report fail
    stubPublicApiFetch({
      ...stubbedSavedReportRoutes(V2_REPORT_RUN_ID),
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            sharedReportItem({
              report_id: V2_ECONOMY_REPORT_ID,
              current_run_id: V2_REPORT_RUN_ID,
              legacy_report_id: null,
              archived: true,
            })
          )
        ),
      [`${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`]: () => errorResponse(500, 'Unavailable'),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then
    expect(
      await screen.findByText(
        'Could not check whether this saved report is yours',
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(ARCHIVE_TEXT.READER_NOTICE)).not.toBeInTheDocument();
    expect(screen.queryByText(ARCHIVE_TEXT.OWNER_NOTICE)).not.toBeInTheDocument();
  });

  test("given a reader opens someone else's archived report with no current run then its first run starts, and the notice shows while it calculates", async () => {
    // Given: another user's archived row, with no current run, whose first
    // run, once asked for, is running (F1 · 1: a reader's page asks for it)
    const firstRunReport = () =>
      v2RunningEconomyReport({
        run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID, status: 'running', completed_at: null }),
      });
    stubPublicApiFetch({
      ...stubbedSavedReportRoutes(null),
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            sharedReportItem({
              report_id: V2_ECONOMY_REPORT_ID,
              current_run_id: null,
              legacy_report_id: null,
              archived: true,
            })
          )
        ),
      [runsPath(V2_ECONOMY_REPORT_ID)]: firstRunRoute(firstRunReport),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(firstRunReport())),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then
    expect(await screen.findByText(/^Calculating the results for/)).toBeInTheDocument();
    expect(screen.getByText(ARCHIVE_TEXT.READER_NOTICE)).toBeInTheDocument();
  });
});

/**
 * The reader's own saved report of the economy report, at its current run,
 * which `report` is read as (a succeeded run unless given). Its row's GET
 * answers what its PATCHes set; `archivePatches` collects each PATCH body
 * that names `archived`.
 */
function stubOwnSavedReport({
  archived,
  report = v2EconomyReport(),
}: {
  archived: boolean;
  /** The economy report, or what it is each time the page reads it. */
  report?: object | (() => object);
}) {
  let ownRow = reportItem({
    report_id: V2_ECONOMY_REPORT_ID,
    current_run_id: V2_REPORT_RUN_ID,
    legacy_report_id: null,
    archived,
  });
  const archivePatches: unknown[] = [];
  const fetchStub = stubPublicApiFetch({
    ...stubbedSavedReportRoutes(V2_REPORT_RUN_ID),
    [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
      jsonResponse(v2ItemEnvelope(typeof report === 'function' ? report() : report)),
    [`${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`]: async (_url, request) => {
      if (request.method === 'PATCH') {
        const body = await request.clone().json();
        if ('archived' in body) {
          archivePatches.push(body);
        }
        ownRow = { ...ownRow, ...body };
      }
      return itemResponse(ownRow);
    },
    ...reportHouseholdRoutes({ userReportId: ASSOCIATION_IDS.REPORT }),
  });
  return { fetchStub, archivePatches };
}

/**
 * The account's saved report of the economy report, with `currentRunId` as
 * its current run, and the report itself with a succeeded run.
 */
function stubSavedReport(currentRunId: string | null) {
  return stubPublicApiFetch(stubbedSavedReportRoutes(currentRunId));
}

/** The routes stubSavedReport answers, for a test that answers one of them its own way. */
function stubbedSavedReportRoutes(currentRunId: string | null) {
  return {
    ...V2_REPORT_PAGE_ROUTES,
    [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
      jsonResponse(
        v2ItemEnvelope(
          sharedReportItem({
            report_id: V2_ECONOMY_REPORT_ID,
            current_run_id: currentRunId,
            legacy_report_id: null,
          })
        )
      ),
    [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    [SAVED_REPORTS_PATH]: () => pageResponse([]),
    [`${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`]: () => errorResponse(404, 'Not found'),
  };
}

/** The path of a report's runs: listed, and asked for. */
const runsPath = (reportId: string) => `${reportPath(reportId)}/runs`;

/**
 * The economy report's runs route: a request for its first run answers
 * the report as `firstRunReport` gives it, at the run the request joins
 * or starts, and its listing names that run.
 */
function firstRunRoute(firstRunReport: () => V2EconomyReportItem): RouteHandler {
  return (_url, request) => {
    const report = firstRunReport();
    return request.method === 'POST'
      ? jsonResponse(v2ItemEnvelope(report), 201)
      : jsonResponse({
          status: 'ok',
          message: null,
          result: {
            report_id: V2_ECONOMY_REPORT_ID,
            kind: 'economy',
            items: report.run ? [report.run] : [],
            current_versions: report.current_versions,
          },
        });
  };
}

/** The runs the report was read at, each once. */
function runsRead(fetchStub: ReturnType<typeof stubPublicApiFetch>): Array<string | null> {
  return [
    ...new Set(
      requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID)).map((url) =>
        url.searchParams.get('run_id')
      )
    ),
  ];
}
