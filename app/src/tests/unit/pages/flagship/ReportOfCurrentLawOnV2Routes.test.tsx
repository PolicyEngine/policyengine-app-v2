import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_SIMULATION_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_DYNAMIC_ID } from '@/tests/fixtures/api/savedDynamicMocks';
import { meItemOfType } from '@/tests/fixtures/api/v2UserMocks';
import { US_CURRENT_LAW_OUTPUT } from '@/tests/fixtures/components/flagship/report/currentLawOverviewMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  PUBLICATION_PATH,
  publicationItem,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';
import {
  policyRoutes,
  reportRoutes,
  ROW_ID,
} from '@/tests/fixtures/pages/flagship/reportAutomaticRerunMocks';
import { budgetWindowPageRoutes } from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';
import { ECONOMY_DATASETS } from '@/tests/fixtures/utils/reproducibilityCodeMocks';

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

vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

/** Both sides of a report of current law alone: neither names a policy. */
const CURRENT_LAW_SIDES = {
  baseline_simulation: v2Simulation(),
  reform_simulation: v2Simulation({ id: V2_REFORM_SIMULATION_ID }),
};

/** A US nationwide report of current law alone, for 2026. */
const currentLawReport = (overrides: Partial<V2EconomyReportItem> = {}) =>
  v2EconomyReport({
    ...CURRENT_LAW_SIDES,
    region_code: 'us',
    dataset_name: ECONOMY_DATASETS.US,
    result: US_CURRENT_LAW_OUTPUT as unknown as V2EconomyReportItem['result'],
    ...overrides,
  });

const failedCurrentLawReport = () =>
  currentLawReport({
    status: 'failed',
    result: null,
    run: v2EconomyRun({ status: 'failed', error_message: 'The simulation failed.' }),
  });

/** The page of a link, in a browser with a signed-in account or, without one, with no accounts. */
function renderPage(link: string, search = '', { signedIn = true } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (
    <QueryClientProvider client={queryClient}>
      <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
        <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
          <FlagshipReportPage userReportId={link} />
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
  render(signedIn ? <AuthTestProvider value={signedInAuthValue()}>{page}</AuthTestProvider> : page);
}

/** The report's page, opened by its owner, whose account may publish reports. */
function openAuthorsReport(
  currentRead: () => V2EconomyReportItem,
  search?: string,
  routes: Parameters<typeof stubPublicApiFetch>[0] = {}
) {
  const fetchStub = stubPublicApiFetch({
    ...policyRoutes(),
    ...reportRoutes({ currentRead }),
    '/v2/me': () => jsonResponse(v2ItemEnvelope(meItemOfType('author'))),
    [PUBLICATION_PATH]: () => jsonResponse(v2ErrorBody('This report is not published.'), 404),
    ...routes,
  });
  renderPage(ROW_ID, search);
  return fetchStub;
}

const tabNames = () =>
  within(screen.getByRole('tablist', { name: 'Report sections' }))
    .getAllByRole('tab')
    .map((tab) => tab.textContent);

const publishButton = () => screen.queryByRole('button', { name: 'Publish' });

describe('FlagshipReportPage on the API v2 routes, a report of current law alone', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    forgetComparisonReports();
    forgetReportPageSessions();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given a one-year report then its Overview shows current law's figures, and its author can't publish it", async () => {
    // When
    openAuthorsReport(() => currentLawReport());

    // Then
    expect(await screen.findByText('Total household net income')).toBeInTheDocument();
    expect(screen.getByText('$18.0tn')).toBeInTheDocument();
    expect(tabNames()).not.toContain('Economic impacts');
    expect(await screen.findByRole('button', { name: 'Archive' })).toBeInTheDocument();
    expect(publishButton()).not.toBeInTheDocument();
  });

  test("given its run failed then its author can't publish it either", async () => {
    // When
    openAuthorsReport(failedCurrentLawReport);

    // Then
    expect(await screen.findByRole('button', { name: 'Archive' })).toBeInTheDocument();
    expect(await screen.findByText('The simulation did not finish')).toBeInTheDocument();
    expect(publishButton()).not.toBeInTheDocument();
  });

  test('given its run failed then the page speaks of the report, not of a reform', async () => {
    // When
    openAuthorsReport(failedCurrentLawReport);

    // Then
    expect(await screen.findByText('The simulation did not finish')).toBeInTheDocument();
    expect(screen.getByText(/while running this report nationwide/)).toBeInTheDocument();
    expect(screen.queryByText(/reform/i)).not.toBeInTheDocument();
  });

  test("given its run failed and its dynamic can't be read then the page doesn't offer to edit a reform", async () => {
    // Given
    const withDynamic = { dynamic_id: V2_DYNAMIC_ID };

    // When
    openAuthorsReport(
      () => ({
        ...failedCurrentLawReport(),
        baseline_simulation: v2Simulation(withDynamic),
        reform_simulation: v2Simulation({ id: V2_REFORM_SIMULATION_ID, ...withDynamic }),
      }),
      undefined,
      {
        [`/v2/dynamics/${V2_DYNAMIC_ID}`]: () =>
          jsonResponse(v2ErrorBody('Something went wrong'), 500),
      }
    );

    // Then
    expect(
      await screen.findByText("Could not load the report's dynamics", undefined, { timeout: 4000 })
    ).toBeInTheDocument();
    expect(screen.queryByText(/reform/i)).not.toBeInTheDocument();
  });

  test("given a link whose report has no saved name then it is titled 'Current law'", async () => {
    // Given
    stubPublicApiFetch({ ...policyRoutes(), ...reportRoutes({ currentRead: currentLawReport }) });

    // When
    renderPage(V2_ECONOMY_REPORT_ID, `?run=${V2_REPORT_RUN_ID}`, { signedIn: false });

    // Then
    expect(await screen.findByText('Total household net income')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Current law' })).toBeInTheDocument();
  });

  test('given it has a public page then its author can still edit that page', async () => {
    // When
    openAuthorsReport(() => currentLawReport(), undefined, {
      [PUBLICATION_PATH]: () => jsonResponse(v2ItemEnvelope(publicationItem())),
    });

    // Then
    expect(await screen.findByText('Total household net income')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Edit public page' })).toBeInTheDocument();
  });

  test("given the dynamic it ran with can't be read then its Overview says so, above the figures", async () => {
    // Given
    const withDynamic = { dynamic_id: V2_DYNAMIC_ID };

    // When
    openAuthorsReport(
      () =>
        currentLawReport({
          baseline_simulation: v2Simulation(withDynamic),
          reform_simulation: v2Simulation({ id: V2_REFORM_SIMULATION_ID, ...withDynamic }),
        }),
      undefined,
      {
        [`/v2/dynamics/${V2_DYNAMIC_ID}`]: () =>
          jsonResponse(v2ErrorBody('Something went wrong'), 500),
      }
    );

    // Then
    expect(await screen.findByText('Total household net income')).toBeInTheDocument();
    expect(
      await screen.findByText("Could not load the report's dynamics", undefined, { timeout: 4000 })
    ).toBeInTheDocument();
  });

  test('given its Python tab then the code makes one simulation of current law', async () => {
    // When
    openAuthorsReport(() => currentLawReport(), '?tab=python');

    // Then
    const section = await screen.findByRole('region', { name: 'Current-law simulation' });
    const code = (await within(section).findByText(/import policyengine as pe/)).textContent ?? '';
    expect(code.match(/pe\.Simulation\(/g)).toHaveLength(1);
    expect(code).toContain('variable="household_net_income"');
  });

  test('given a report with a reform then it is drawn as before, and its author can publish it', async () => {
    // When
    openAuthorsReport(() => v2EconomyReport({ region_code: 'us' }));

    // Then
    expect(await screen.findByRole('button', { name: 'Publish' })).toBeInTheDocument();
    await waitFor(() => expect(tabNames()).toContain('Economic impacts'));
    expect(screen.queryByText('Total household net income')).not.toBeInTheDocument();
  });

  test('given a budget window of current law then it is drawn as before', async () => {
    // Given
    stubPublicApiFetch(
      budgetWindowPageRoutes(() => ({ ...v2FinishedBudgetWindowReport(), ...CURRENT_LAW_SIDES }))
    );

    // When
    renderPage(V2_BUDGET_WINDOW_REPORT_ID, `?run=${V2_BUDGET_WINDOW_RUN_ID}`, { signedIn: false });
    await userEvent.click(await screen.findByRole('tab', { name: /^2026/ }));

    // Then
    await waitFor(() => expect(tabNames()).toContain('Economic impacts'));
    expect(screen.queryByText('Total household net income')).not.toBeInTheDocument();
  });
});
