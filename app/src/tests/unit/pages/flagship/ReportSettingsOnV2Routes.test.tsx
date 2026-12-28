import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  v2EconomyReport,
  v2EconomyRun,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  errorResponse,
  itemResponse,
  meItemOfType,
  pageResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  LINK_HOUSEHOLDS_LABEL,
  ownersReportItem,
} from '@/tests/fixtures/components/flagship/report/linkHouseholdsSwitchMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  holdAnswer,
  policyRoutes,
  reportRoutes,
  ROW_ID,
  savedReportPath,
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

const SETTINGS_LABEL = 'Report settings';
const API_REFUSAL = 'The report could not be changed.';

/** The saved report's current run, which failed. */
const failedReport = () =>
  v2EconomyReport({
    status: 'failed',
    result: null,
    run: v2EconomyRun({ status: 'failed', error_message: 'The worker was lost.' }),
  });

/** The saved report's page, opened by a signed-in user. */
function renderPage() {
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

/** API v2's answers for the page, with `overrides` in place of some of them. */
function stubPage(
  report: Parameters<typeof reportRoutes>[0],
  overrides: Record<string, RouteHandler> = {}
) {
  stubPublicApiFetch({
    ...policyRoutes(),
    ...reportRoutes(report),
    '/v2/me': () => jsonResponse(v2ItemEnvelope(meItemOfType('standard'))),
    ...overrides,
  });
}

describe("FlagshipReportPage's report settings on the API v2 routes", () => {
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

  test("given the owner's report then its cover opens the settings, whose switch saves at once, and the Household tab has no switch", async () => {
    // Given
    const user = userEvent.setup();
    const changes: unknown[] = [];
    let stored = ownersReportItem({ id: ROW_ID });
    stubPage(
      { currentRead: () => v2EconomyReport() },
      {
        [savedReportPath(ROW_ID)]: async (_url, request) => {
          if (request.method === 'PATCH') {
            const change = await request.clone().json();
            changes.push(change);
            stored = { ...stored, ...change };
          }
          return itemResponse(stored);
        },
      }
    );
    renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Household' }));
    expect(screen.queryByRole('switch', { name: LINK_HOUSEHOLDS_LABEL })).not.toBeInTheDocument();

    // When
    const settingsButton = within(screen.getByRole('banner')).getByRole('button', {
      name: SETTINGS_LABEL,
    });
    await user.click(settingsButton);
    const settings = await screen.findByRole('dialog', { name: SETTINGS_LABEL });
    const linkSwitch = within(settings).getByRole('switch', { name: LINK_HOUSEHOLDS_LABEL });
    expect(linkSwitch).not.toBeChecked();
    await user.click(linkSwitch);

    // Then
    await waitFor(() => expect(changes).toEqual([{ show_households: true }]));
    await waitFor(() => expect(linkSwitch).toHaveAttribute('aria-disabled', 'false'));
    expect(linkSwitch).toBeChecked();

    // Then: closed, the focus is back on the button
    await user.click(within(settings).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(settings).not.toBeInTheDocument());
    expect(settingsButton).toHaveFocus();
  });

  test.each([
    ['failed', failedReport],
    ['is still calculating', () => v2RunningEconomyReport()],
  ])(
    "given the owner's report whose current run %s then its cover still opens the settings",
    async (_state, currentRead) => {
      // Given
      const user = userEvent.setup();
      stubPage({ currentRead });
      renderPage();

      // When
      await user.click(await screen.findByRole('button', { name: SETTINGS_LABEL }));

      // Then
      const settings = await screen.findByRole('dialog', { name: SETTINGS_LABEL });
      expect(
        within(settings).getByRole('switch', { name: LINK_HOUSEHOLDS_LABEL })
      ).toBeInTheDocument();
    }
  );

  test('given the settings are closed before a change fails then they open again and say why', async () => {
    // Given
    const user = userEvent.setup();
    const refusal = holdAnswer();
    stubPage(
      { currentRead: () => v2EconomyReport() },
      {
        [savedReportPath(ROW_ID)]: async (_url, request) => {
          if (request.method === 'PATCH') {
            await refusal.released;
            return errorResponse(503, API_REFUSAL);
          }
          return itemResponse(ownersReportItem({ id: ROW_ID }));
        },
      }
    );
    renderPage();
    await user.click(await screen.findByRole('button', { name: SETTINGS_LABEL }));
    await user.click(await screen.findByRole('switch', { name: LINK_HOUSEHOLDS_LABEL }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // When
    refusal.release();

    // Then
    const settings = await screen.findByRole('dialog', { name: SETTINGS_LABEL });
    expect(within(settings).getByRole('alert')).toHaveTextContent(
      `The change was not saved: ${API_REFUSAL}`
    );
    expect(
      within(settings).getByRole('switch', { name: LINK_HOUSEHOLDS_LABEL })
    ).not.toBeChecked();
  });

  test("given someone else's report then there are no settings", async () => {
    // Given
    stubPage(
      { currentRead: () => v2EconomyReport(), owner: false },
      { '/v2/user-reports': () => pageResponse([]) }
    );

    // When
    renderPage();

    // Then: "Save to my reports" shows once the page knows the report isn't the reader's
    expect(await screen.findByRole('button', { name: 'Save to my reports' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: SETTINGS_LABEL })).not.toBeInTheDocument();
  });
});
