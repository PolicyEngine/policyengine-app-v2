import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { components } from '@/api/publicApi/schema';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import { saveReportMeta } from '@/libs/flagship/runReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2EconomyReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { sharedReportItem } from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  CTC_AMOUNT,
  OLD_LINE,
  policyRoutes,
  reportRoutes,
  ROW_ID,
} from '@/tests/fixtures/pages/flagship/reportAutomaticRerunMocks';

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

/** Current law for the Child Tax Credit's base amount, below the reform's $2,500. */
const CTC_CURRENT_LAW: components['schemas']['MetadataCatalogParameter'] = {
  id: 'c0000000-0000-4000-8000-000000000001',
  name: CTC_AMOUNT,
  label: 'Child Tax Credit base amount',
  description: null,
  data_type: 'float',
  unit: 'currency-USD',
  economy: true,
  household: true,
  values: [{ start_date: '2025-01-01T00:00:00', end_date: null, value: 2000 }],
};

/** The model catalog's parameters, with the Child Tax Credit's base amount among them. */
function catalogWithCtc(url: URL) {
  const names = url.searchParams.getAll('name');
  const result = catalogParametersResult(names);
  const asksForCtc = names.includes(CTC_AMOUNT);
  return jsonResponse({
    status: 'ok',
    message: null,
    result: {
      ...result,
      parameters: [...result.parameters, ...(asksForCtc ? [CTC_CURRENT_LAW] : [])],
      node_labels: asksForCtc
        ? { ...result.node_labels, 'gov.irs.credits.ctc': 'Child Tax Credit' }
        : result.node_labels,
      missing_names: result.missing_names.filter((name) => name !== CTC_AMOUNT),
    },
  });
}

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
    const cover = await screen.findByRole('banner');
    expect(
      await within(cover).findByRole('heading', { level: 1, name: SAVED_REPORT_NAME })
    ).toBeInTheDocument();
    expect(within(cover).queryByText('The title the run was given')).not.toBeInTheDocument();
  });

  test("given the run shown then the cover's place and year go on to its .py version and the day it was calculated, without the country package's version", async () => {
    // When
    renderPage();

    // Then
    const cover = await screen.findByRole('banner');
    const runDetails = await within(cover).findByText(OLD_LINE);
    expect(runDetails.parentElement).toHaveTextContent(
      'California · 2026 · policyengine.py v. 4.18.11 · Calculated Oct. 29, 2026'
    );
    expect(cover).not.toHaveTextContent('policyengine-us');
    expect(cover).not.toHaveTextContent('Calculated with');
  });
});
