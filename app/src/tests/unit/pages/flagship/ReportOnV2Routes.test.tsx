import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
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
  v2BudgetWindowReport,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { ASSOCIATION_IDS, LEGACY_IDS, sharedReportItem } from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';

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

const CTC_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
const reportPath = (reportId: string) => `/v2/reports/${reportId}`;
const sharedPath = (rowId: string) => `/v2/shared-reports/${rowId}`;
const LEGACY_LOOKUP_PATH = `/v2/reports/by-legacy-number/${V2_LEGACY_REPORT_NUMBER}`;

/** The reform's v2 policy: a larger Child Tax Credit. */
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

const baseRoutes = {
  [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () => jsonResponse(v2ItemEnvelope(reformPolicy)),
  '/v2/model-catalog/parameters': (url: URL) =>
    jsonResponse({
      status: 'ok',
      message: null,
      result: catalogParametersResult(url.searchParams.getAll('name')),
    }),
  [sharedPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ErrorBody('Not found'), 404),
};

function renderPage(link: string, navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <NavigationProvider value={navigation}>
        <FlagshipReportPage userReportId={link} />
      </NavigationProvider>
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
      ...baseRoutes,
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
      ...baseRoutes,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(v2ItemEnvelope(v2RunningEconomyReport())),
    });

    // When
    renderPage(V2_ECONOMY_REPORT_ID);

    // Then
    expect(await screen.findByText('Calculating the results for California')).toBeInTheDocument();
    expect(screen.getByText('Running the regions')).toBeInTheDocument();
  });

  test("given a v2 report whose run failed then the run's message shows", async () => {
    // Given
    stubPublicApiFetch({
      ...baseRoutes,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              status: 'failed',
              result: null,
              run: v2EconomyRun({
                status: 'failed',
                error: {
                  code: 'invalid_input',
                  message: 'The policy changes an unknown parameter',
                },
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

  test('given a link to no report then it says the report is not found', async () => {
    // Given
    stubPublicApiFetch({
      ...baseRoutes,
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
      ...baseRoutes,
      [sharedPath(ASSOCIATION_IDS.REPORT)]: () =>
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
      ...baseRoutes,
      [sharedPath(ASSOCIATION_IDS.REPORT)]: () => jsonResponse(v2ItemEnvelope(sharedReportItem())),
    });

    // When
    renderPage(ASSOCIATION_IDS.REPORT);

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, `/us/report/${LEGACY_IDS.REPORT}`).length).toBeGreaterThan(0)
    );
    expect(requestsTo(fetchStub, reportPath(ASSOCIATION_IDS.REPORT))).toHaveLength(0);
  });

  test('given a v1 report number migrated to v2 then the page moves to the v2 report link', async () => {
    // Given
    stubPublicApiFetch({
      ...baseRoutes,
      [LEGACY_LOOKUP_PATH]: () =>
        jsonResponse(
          v2ItemEnvelope(v2EconomyReport({ legacy_report_id: V2_LEGACY_REPORT_NUMBER }))
        ),
    });

    // When
    const navigation = renderPage(String(V2_LEGACY_REPORT_NUMBER));

    // Then
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith(`/us/report/${V2_ECONOMY_REPORT_ID}`)
    );
  });

  test('given a v1 report number not migrated then the v1 report shows, as before', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
      [LEGACY_LOOKUP_PATH]: () => jsonResponse(v2ErrorBody('Not found'), 404),
    });

    // When
    const navigation = renderPage(String(V2_LEGACY_REPORT_NUMBER));

    // Then
    await waitFor(() =>
      expect(requestsTo(fetchStub, `/us/report/${V2_LEGACY_REPORT_NUMBER}`).length).toBeGreaterThan(
        0
      )
    );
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
      provisions: [
        { path: CTC_AMOUNT, breadcrumb: 'CTC', unit: null, baselineValue: 2000, value: 2500 },
      ],
      year: '2026',
      reformId: null,
      budgetWindowYears: 3,
    });
    const fetchStub = stubPublicApiFetch({
      ...baseRoutes,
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
