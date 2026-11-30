import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  pageResponse,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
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

function renderSignedIn(link: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AuthTestProvider value={signedInAuthValue()}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${link}`, search: '' }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={link} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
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

  test("given a v2 report's own link then the account's saved reports are listed once", async () => {
    // Given: the reader has no saved report of it
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      [SAVED_REPORTS_PATH]: () => pageResponse([]),
      [`${SAVED_REPORTS_PATH}/${V2_ECONOMY_REPORT_ID}`]: () => errorResponse(404, 'Not found'),
    });

    // When
    renderSignedIn(V2_ECONOMY_REPORT_ID);

    // Then: the record's lookup lists them; the validation pin reuses what it found
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    await waitFor(() =>
      expect(requestsTo(fetchStub, SAVED_REPORTS_PATH).length).toBeGreaterThan(0)
    );
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(requestsTo(fetchStub, SAVED_REPORTS_PATH)).toHaveLength(1);
  });

  test("given someone else's saved report link then the reader's saved reports are not listed", async () => {
    // Given: the link is another user's saved row naming a v2 report
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      [sharedReportPath(ASSOCIATION_IDS.REPORT)]: () =>
        jsonResponse(
          v2ItemEnvelope(
            sharedReportItem({ report_id: V2_ECONOMY_REPORT_ID, legacy_report_id: null })
          )
        ),
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
      [SAVED_REPORTS_PATH]: () => pageResponse([]),
      [`${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`]: () => errorResponse(404, 'Not found'),
    });

    // When
    renderSignedIn(ASSOCIATION_IDS.REPORT);

    // Then: a saved row's ID is never a report's, so only that row is read
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    await waitFor(() =>
      expect(
        requestsTo(fetchStub, `${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`).length
      ).toBeGreaterThan(0)
    );
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(requestsTo(fetchStub, SAVED_REPORTS_PATH)).toHaveLength(0);
  });
});
