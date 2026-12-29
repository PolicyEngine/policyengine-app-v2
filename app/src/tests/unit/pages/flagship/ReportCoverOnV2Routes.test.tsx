import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import { saveReportMeta } from '@/libs/flagship/runReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2EconomyReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { sharedReportItem } from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  OLD_LINE,
  policyRoutes,
  reportRoutes,
  ROW_ID,
} from '@/tests/fixtures/pages/flagship/reportAutomaticRerunMocks';
import { catalogWithCtc } from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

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

const PARAMETERS_PATH = '/v2/model-catalog/parameters';

/** The saved report's name (its user-report association's), which heads the report. */
const SAVED_REPORT_NAME = sharedReportItem().name ?? '';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AuthTestProvider value={makeAuthValue()}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${ROW_ID}`, search: '' }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={ROW_ID} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
}

describe("FlagshipReportPage's cover on the API v2 routes", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    forgetComparisonReports();
    forgetReportPageSessions();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
    stubPublicApiFetch({
      ...policyRoutes(),
      [PARAMETERS_PATH]: catalogWithCtc,
      ...reportRoutes({ currentRead: () => v2EconomyReport() }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a reform that raises only the Child Tax Credit's base amount then the cover is headed by the report's name, once the changes have loaded", async () => {
    // When
    renderPage();

    // Then: the reform's change has loaded, with its current-law value
    expect((await screen.findAllByText('Maximum credit per child')).length).toBeGreaterThan(0);
    const cover = screen.getByRole('banner');
    expect(
      within(cover).getByRole('heading', { level: 1, name: SAVED_REPORT_NAME })
    ).toBeInTheDocument();
    expect(within(cover).queryByText(/the Child Tax Credit$/)).not.toBeInTheDocument();
  });

  test("given a title stored with the run that differs from the saved report's name then the cover is headed by the name", async () => {
    // Given: the title the run was given, before its owner renamed the saved report
    saveReportMeta(ROW_ID, {
      title: 'The title the run was given',
      sourceNote: '',
      createdAt: '2026-10-29T12:00:00Z',
    });

    // When
    renderPage();

    // Then
    const title = await screen.findByRole('heading', { level: 1, name: SAVED_REPORT_NAME });
    expect(screen.getByRole('banner')).toContainElement(title);
    expect(screen.queryByText('The title the run was given')).not.toBeInTheDocument();
  });

  test("given the owner's saved report whose first run is starting then its cover shows already", async () => {
    // Given: a saved report with no current run, whose first run isn't answered yet
    const fetchStub = stubPublicApiFetch({
      ...policyRoutes(),
      [PARAMETERS_PATH]: catalogWithCtc,
      ...reportRoutes({
        currentRead: () => v2EconomyReport(),
        currentRunId: null,
        rerun: () => new Promise(() => {}),
      }),
    });

    // When
    renderPage();

    // Then
    expect(
      await screen.findByRole('status', { name: 'Starting the calculation' })
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).getByRole('heading', { level: 1, name: SAVED_REPORT_NAME })
    ).toBeInTheDocument();
    // The page's own reads are out before the test ends: the Household tab's are the last.
    await waitFor(() => expect(requestsTo(fetchStub, '/v2/user-households')).not.toHaveLength(0));
  });

  test("given the run shown then the cover's place and year go on to its .py version and the day it was calculated, without the country package's version", async () => {
    // When
    renderPage();

    // Then
    const runDetails = await screen.findByText(OLD_LINE);
    const cover = screen.getByRole('banner');
    expect(runDetails.parentElement).toHaveTextContent(
      'California · 2026 · policyengine.py v. 4.18.11 · Calculated Oct. 29, 2026'
    );
    expect(cover).not.toHaveTextContent('policyengine-us');
    expect(cover).not.toHaveTextContent('Calculated with');
  });
});
