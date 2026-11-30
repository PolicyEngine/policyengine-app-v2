import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { comparisonReports, forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { saveReportMeta } from '@/libs/flagship/runReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_ECONOMY_REPORT_ID,
  V2_LEGACY_REPORT_NUMBER,
  V2_REFORM_POLICY_ID,
  V2_REPORT_REGION,
  V2_SECOND_YEAR_REPORT_ID,
  v2BudgetWindowReport,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2RunningEconomyReport,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { ASSOCIATION_IDS, LEGACY_IDS, sharedReportItem } from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  CTC_PROVISION,
  LEGACY_LOOKUP_PATH,
  RECORD_DELAY_MS,
  reportPath,
  sharedReportPath,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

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

/** The query client the last rendered page used, to read what the session holds. */
let renderedQueryClient: QueryClient | null = null;

function renderPage(
  link: string,
  navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
  search = ''
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderedQueryClient = queryClient;
  render(
    <QueryClientProvider client={queryClient}>
      <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
        <NavigationProvider value={navigation}>
          <FlagshipReportPage userReportId={link} />
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
  return navigation;
}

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
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID)).length).toBeGreaterThan(0);
    expect(requestsTo(fetchStub, `/us/report/${V2_ECONOMY_REPORT_ID}`)).toHaveLength(0);
  });

  test('given a v2 report still running then its run shows, with the region', async () => {
    // Given
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2RunningEconomyReport())),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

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
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    expect(await screen.findByText(/The policy changes an unknown parameter/)).toBeInTheDocument();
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
    renderPage(V2_ECONOMY_REPORT_ID);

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
    renderPage(V2_ECONOMY_REPORT_ID);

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
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    expect(await screen.findByText('Report not found')).toBeInTheDocument();
  });

  test("given a saved report's link naming a v2 report then the owner's title shows on its results", async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            sharedReportItem({ report_id: V2_ECONOMY_REPORT_ID, legacy_report_id: null })
          )
        ),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });

    // When
    renderPage(ASSOCIATION_IDS.REPORT);

    // Then
    expect(
      await screen.findByRole('heading', { level: 1, name: 'CTC to $3,600' })
    ).toBeInTheDocument();
    expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID)).length).toBeGreaterThan(0);
  });

  test('given a saved report not yet migrated then it opens through its v1 report', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(v2ItemEnvelope(sharedReportItem())),
    });

    // When
    renderPage(ASSOCIATION_IDS.REPORT);

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, `/us/report/${LEGACY_IDS.REPORT}`).length).toBeGreaterThan(0)
    );
    expect(requestsTo(fetchStub, reportPath(ASSOCIATION_IDS.REPORT))).toHaveLength(0);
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

  test("given this browser's record keeps the budget window's report then the window is read, not submitted", async () => {
    // Given
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      budgetWindowReportId: V2_BUDGET_WINDOW_REPORT_ID,
      title: 'CTC to $2,500',
      sourceNote: null,
      provisions: [CTC_PROVISION],
      year: '2026',
      reformId: null,
      budgetWindowYears: 3,
    });
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2BudgetWindowReport())),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, reportPath(V2_BUDGET_WINDOW_REPORT_ID)).length).toBeGreaterThan(
        0
      )
    );
    const submissions = fetchStub.mock.calls.filter(
      ([input]) => (input as Request).method === 'POST'
    );
    expect(submissions).toHaveLength(0);
  });
});

describe('FlagshipReportPage on the v2 routes, trying a failed year again', () => {
  const FAILED_YEAR_REPORT_ID = '9d5f6a7b-8c9d-4e0f-a1b2-3c4d5e6f7a8b';
  const COMPARISON = {
    countryId: 'us',
    regionCode: V2_REPORT_REGION,
    baselinePolicyId: null,
    reformPolicyId: V2_REFORM_POLICY_ID,
  };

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

  test("given this browser kept a year's failed report then trying again keeps the new report, not the failed one", async () => {
    // Given
    const user = userEvent.setup();
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      title: 'CTC to $2,500',
      sourceNote: null,
      provisions: [CTC_PROVISION],
      year: '2026',
      reformId: null,
      budgetWindowYears: 3,
    });
    localStorage.setItem(
      `pe-flagship-v2-report-years-${V2_ECONOMY_REPORT_ID}`,
      JSON.stringify({ '2027': FAILED_YEAR_REPORT_ID })
    );
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()), 201),
      [reportPath(FAILED_YEAR_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              id: FAILED_YEAR_REPORT_ID,
              year: 2027,
              status: 'failed',
              result: null,
              run: v2EconomyRun({ status: 'failed', error_message: 'It failed' }),
            })
          )
        ),
      [reportPath(V2_SECOND_YEAR_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(v2RunningEconomyReport({ id: V2_SECOND_YEAR_REPORT_ID, year: 2027 }))
        ),
    });
    renderPage(
      V2_ECONOMY_REPORT_ID,
      { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
      '?tab=economy'
    );
    await user.click(await screen.findByRole('tab', { name: /^2027,/ }));
    await screen.findByText('Could not calculate 2027');
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      '/v2/reports': () =>
        jsonResponse(
          v2ItemEnvelope(v2RunningEconomyReport({ id: V2_SECOND_YEAR_REPORT_ID, year: 2027 })),
          201
        ),
    });

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    await screen.findByText('Calculating 2027');
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem(`pe-flagship-v2-report-years-${V2_ECONOMY_REPORT_ID}`)!)
      ).toEqual({ '2027': V2_SECOND_YEAR_REPORT_ID })
    );
    expect(comparisonReports.year(COMPARISON, 2027)).toBe(V2_SECOND_YEAR_REPORT_ID);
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

  test("given this browser's record keeps its window's report but loads after the report then the window is read, not submitted", async () => {
    // Given: the record, with the window's report, comes after the report's results
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      budgetWindowReportId: V2_BUDGET_WINDOW_REPORT_ID,
      title: 'Kept in this browser',
      sourceNote: null,
      provisions: [CTC_PROVISION],
      year: '2026',
      reformId: null,
      budgetWindowYears: 3,
    });
    saveReportMeta(V2_ECONOMY_REPORT_ID, {
      title: 'Kept in this browser',
      sourceNote: '',
      provisions: [CTC_PROVISION],
      createdAt: '2026-10-20T10:00:00Z',
      budgetWindow: { startYear: 2026, windowSize: 3 },
    });
    const findRecordByReportId = LocalStorageFlagshipReportStore.prototype.findByReportId;
    const delayedRecordLookup = vi
      .spyOn(LocalStorageFlagshipReportStore.prototype, 'findByReportId')
      .mockImplementation(async function (this: LocalStorageFlagshipReportStore, reportId: string) {
        await new Promise((resolve) => setTimeout(resolve, RECORD_DELAY_MS));
        return findRecordByReportId.call(this, reportId);
      });
    // Restore only this spy: vi.restoreAllMocks() would also reset the
    // setup file's window.matchMedia mock, and break later tests' pages.
    onTestFinished(() => delayedRecordLookup.mockRestore());
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2BudgetWindowReport())),
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()), 201),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, reportPath(V2_BUDGET_WINDOW_REPORT_ID)).length).toBeGreaterThan(
        0
      )
    );
    const submissions = fetchStub.mock.calls.filter(
      ([input]) => (input as Request).method === 'POST'
    );
    expect(submissions).toHaveLength(0);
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
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
  });
});

describe('FlagshipReportPage on the v2 routes, trying a failed budget window again', () => {
  const FAILED_WINDOW_ID = '9c4e5f6a-7b8c-4d9e-a0f1-2b3c4d5e6f7a';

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

  test("given this browser's record kept a failed window then trying again keeps the new window on the record the session holds", async () => {
    // Given
    const user = userEvent.setup();
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      budgetWindowReportId: FAILED_WINDOW_ID,
      title: 'CTC to $2,500',
      sourceNote: null,
      provisions: [CTC_PROVISION],
      year: '2026',
      reformId: null,
      budgetWindowYears: 3,
    });
    stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      [reportPath(FAILED_WINDOW_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2BudgetWindowReport({
              id: FAILED_WINDOW_ID,
              status: 'failed',
              run: null,
            })
          )
        ),
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2BudgetWindowReport()), 201),
    });
    renderPage(
      V2_ECONOMY_REPORT_ID,
      { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
      '?tab=economy'
    );
    await user.click(await screen.findByRole('tab', { name: /^2026,/ }));

    // When
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() => {
      const held = renderedQueryClient!
        .getQueriesData<{ budgetWindowReportId?: string } | null>({
          queryKey: ['flagship-report-record'],
        })
        .map(([, record]) => record?.budgetWindowReportId)
        .filter(Boolean);
      expect(held).toEqual([V2_BUDGET_WINDOW_REPORT_ID]);
    });
  });
});
