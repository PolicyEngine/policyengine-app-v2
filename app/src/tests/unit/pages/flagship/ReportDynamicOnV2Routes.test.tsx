import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REFORM_SIMULATION_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_DYNAMIC_ID, v2DynamicItem } from '@/tests/fixtures/api/savedDynamicMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  reportPath,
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

const DYNAMIC_PATH = `/v2/dynamics/${V2_DYNAMIC_ID}`;

/** A report whose two sides ran with the dynamic: the income elasticity at -0.05. */
function reportWithDynamic(overrides: Parameters<typeof v2EconomyReport>[0] = {}) {
  return v2EconomyReport({
    baseline_simulation: v2Simulation({ dynamic_id: V2_DYNAMIC_ID }),
    reform_simulation: v2Simulation({
      id: V2_REFORM_SIMULATION_ID,
      policy_id: V2_REFORM_POLICY_ID,
      dynamic_id: V2_DYNAMIC_ID,
    }),
    ...overrides,
  });
}

/** The report page's routes, with the dynamic-parameter category and the report's dynamic. */
function stubReportRoutes({
  report = reportWithDynamic(),
  dynamic = () => jsonResponse(v2ItemEnvelope(v2DynamicItem(V2_DYNAMIC_ID))),
}: { report?: ReturnType<typeof v2EconomyReport>; dynamic?: () => Response } = {}) {
  return stubPublicApiFetch({
    ...V2_REPORT_PAGE_ROUTES,
    '/v2/model-catalog/dynamic-parameters': () =>
      jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    [DYNAMIC_PATH]: dynamic,
    [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(report)),
  });
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <LocationProvider
        value={{
          pathname: `/us/report/${V2_ECONOMY_REPORT_ID}`,
          search: `?run=${V2_REPORT_RUN_ID}`,
        }}
      >
        <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
          <FlagshipReportPage userReportId={V2_ECONOMY_REPORT_ID} />
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
}

describe("FlagshipReportPage on the v2 report routes, the report's dynamic", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    forgetComparisonReports();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given a report whose sides ran with a dynamic then the Adjust panel's Model assumptions hold its values", async () => {
    // Given
    const fetchStub = stubReportRoutes();
    renderPage();
    await screen.findByRole('tab', { name: 'Validation' });

    // When
    await userEvent.click(screen.getByRole('button', { name: /open modify reform/i }));

    // Then
    const section = await screen.findByRole('region', { name: 'Model assumptions' });
    // Its -0.05, as a percentage.
    expect(within(section).getByRole('spinbutton', { name: /^New value for / })).toHaveValue(-5);
    expect(requestsTo(fetchStub, DYNAMIC_PATH).length).toBeGreaterThan(0);
  });

  test("given the report's dynamic cannot be read then the page says so, and the Adjust panel can neither recompute nor go to Build", async () => {
    // Given
    stubReportRoutes({
      dynamic: () => jsonResponse(v2ErrorBody('Service unavailable'), 503),
    });
    renderPage();

    // When
    const notice = await screen.findByText("Could not load the report's dynamics");
    await userEvent.click(screen.getByRole('button', { name: /open modify reform/i }));

    // Then
    expect(notice).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /recompute/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
  });

  test('given a report whose run failed then Edit the reform takes its dynamic to Build with its changes', async () => {
    // Given
    stubReportRoutes({
      report: reportWithDynamic({
        status: 'failed',
        result: null,
        run: v2EconomyRun({ status: 'failed', error_message: 'The simulation ran out of memory' }),
      }),
    });
    renderPage();
    const page = await screen.findByText(/The simulation ran out of memory/);

    // When
    await userEvent.click(await screen.findByRole('button', { name: 'Edit the reform' }));

    // Then
    expect(page).toBeInTheDocument();
    await waitFor(() =>
      expect(getDraftReform()?.dynamics).toEqual([
        expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.05 }),
      ])
    );
    expect(getDraftReform()?.provisions.length).toBeGreaterThan(0);
  });

  test('given a report whose run failed and whose dynamic cannot be read then the page says so beside the failure', async () => {
    // Given
    stubReportRoutes({
      report: reportWithDynamic({
        status: 'failed',
        result: null,
        run: v2EconomyRun({ status: 'failed', error_message: 'The simulation ran out of memory' }),
      }),
      dynamic: () => jsonResponse(v2ErrorBody('Service unavailable'), 503),
    });

    // When
    renderPage();

    // Then
    expect(await screen.findByText(/The simulation ran out of memory/)).toBeInTheDocument();
    expect(await screen.findByText("Could not load the report's dynamics")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit the reform' })).toBeNull();
  });

  test('given a report that ran with no dynamic then no dynamic is read', async () => {
    // Given
    const fetchStub = stubReportRoutes({ report: v2EconomyReport() });
    renderPage();
    await screen.findByRole('tab', { name: 'Validation' });

    // When
    await userEvent.click(screen.getByRole('button', { name: /open modify reform/i }));

    // Then
    expect(
      within(document.body).getByRole('button', { name: 'Add model assumptions' })
    ).toBeInTheDocument();
    expect(requestsTo(fetchStub, DYNAMIC_PATH)).toEqual([]);
  });
});
