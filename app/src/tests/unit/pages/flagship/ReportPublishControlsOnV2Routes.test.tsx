import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { meItemOfType } from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  PUBLICATION_PATH,
  publicationItem,
  REPORT_ADDRESS,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';
import {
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

/** The saved report's current run, which failed. */
const failedReport = () =>
  v2EconomyReport({
    status: 'failed',
    result: null,
    run: v2EconomyRun({ status: 'failed', error_message: 'The worker was lost.' }),
  });

/** The saved report's page, opened by its owner, who is signed in. */
function renderOwnersPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AuthTestProvider value={signedInAuthValue()}>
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

describe("FlagshipReportPage's publishing controls on the API v2 routes", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    forgetComparisonReports();
    forgetReportPageSessions();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test.each([
    ['failed', failedReport],
    ['is still calculating', () => v2RunningEconomyReport()],
  ])(
    "given an author's published report whose current run %s then its page still offers to edit and open the public page",
    async (_state, currentRead) => {
      stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({ currentRead }),
        '/v2/me': () => jsonResponse(v2ItemEnvelope(meItemOfType('author'))),
        [PUBLICATION_PATH]: () => jsonResponse(v2ItemEnvelope(publicationItem())),
      });

      renderOwnersPage();

      expect(await screen.findByRole('button', { name: 'Edit public page' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open public page' })).toHaveAttribute(
        'href',
        `/us/research/${REPORT_ADDRESS}`
      );
    }
  );

  test("given an admin's own report on the current versions then \"Recalculate on the same version\" sits in the cover's row of buttons, right of \"Publish\"", async () => {
    // Given
    stubPublicApiFetch({
      ...policyRoutes(),
      ...reportRoutes({ currentRead: () => v2EconomyReport() }),
      '/v2/me': () => jsonResponse(v2ItemEnvelope(meItemOfType('admin'))),
      [PUBLICATION_PATH]: () => jsonResponse(v2ErrorBody('This report is not published.'), 404),
    });

    // When
    renderOwnersPage();

    // Then
    const recalculate = await screen.findByRole('button', {
      name: 'Recalculate on the same version',
    });
    const publish = await screen.findByRole('button', { name: 'Publish' });
    expect(recalculate.parentElement).toBe(publish.parentElement);
    expect(publish.compareDocumentPosition(recalculate)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
