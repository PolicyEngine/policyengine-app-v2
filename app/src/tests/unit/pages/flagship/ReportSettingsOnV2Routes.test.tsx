import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { DISABLED_AUTH, type AuthContextValue } from '@/libs/auth/AuthContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { itemResponse, meItemOfType, pageResponse } from '@/tests/fixtures/api/v2UserMocks';
import {
  LINK_HOUSEHOLDS_LABEL,
  ownersReportItem,
} from '@/tests/fixtures/components/flagship/report/linkHouseholdsSwitchMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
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

/** A saved report's page at an address (`search`), opened by a signed-in user unless `auth` says otherwise. */
function renderPage(
  search: string,
  { auth = signedInAuthValue(), link = ROW_ID }: { auth?: AuthContextValue; link?: string } = {}
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AuthTestProvider value={auth}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={link} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
}

/** API v2's answers for the page of a report with results, with `overrides` in place of some. */
function stubPage({
  owner = true,
  overrides = {},
}: { owner?: boolean; overrides?: Record<string, RouteHandler> } = {}) {
  stubPublicApiFetch({
    ...policyRoutes(),
    ...reportRoutes({ currentRead: () => v2EconomyReport(), owner }),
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

  test("given the owner's report then its last tab holds the settings, whose switch saves at once", async () => {
    // Given
    const user = userEvent.setup();
    const changes: unknown[] = [];
    let stored = ownersReportItem({ id: ROW_ID });
    stubPage({
      overrides: {
        [savedReportPath(ROW_ID)]: async (_url, request) => {
          if (request.method === 'PATCH') {
            const change = await request.clone().json();
            changes.push(change);
            stored = { ...stored, ...change };
          }
          return itemResponse(stored);
        },
      },
    });

    // When
    renderPage('?tab=settings');

    // Then
    const settingsTab = await screen.findByRole('tab', { name: SETTINGS_LABEL });
    expect(screen.getAllByRole('tab').at(-1)).toBe(settingsTab);
    expect(settingsTab).toHaveAttribute('aria-selected', 'true');
    const settings = screen.getByRole('tabpanel', { name: SETTINGS_LABEL });
    expect(within(settings).getByRole('heading', { name: SETTINGS_LABEL })).toBeInTheDocument();
    const linkSwitch = within(settings).getByRole('switch', { name: LINK_HOUSEHOLDS_LABEL });
    expect(linkSwitch).not.toBeChecked();

    // When
    await user.click(linkSwitch);

    // Then
    await waitFor(() => expect(changes).toEqual([{ show_households: true }]));
    await waitFor(() => expect(linkSwitch).toHaveAttribute('aria-disabled', 'false'));
    expect(linkSwitch).toBeChecked();
  });

  test("given a reader opens the address of someone else's report settings then there are none, and the Overview opens", async () => {
    // Given
    stubPage({ owner: false, overrides: { '/v2/user-reports': () => pageResponse([]) } });

    // When
    renderPage('?tab=settings');

    // Then: "Save to my reports" shows once the page knows the report isn't the reader's
    expect(await screen.findByRole('button', { name: 'Save to my reports' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: SETTINGS_LABEL })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('Overview');
  });

  test('given a report saved only in this browser then there are no settings, and the Overview opens', async () => {
    // Given
    const title = 'Larger Child Tax Credit';
    await new LocalStorageFlagshipReportStore('v2').create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
      title,
      sourceNote: null,
      year: '2026',
    });
    stubPage();

    // When
    renderPage(`?run=${V2_REPORT_RUN_ID}&tab=settings`, {
      auth: DISABLED_AUTH,
      link: V2_ECONOMY_REPORT_ID,
    });

    // Then: the cover's name is the browser's own record's, so the page has read it
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { selected: true })).toHaveAccessibleName('Overview');
    expect(screen.queryByRole('tab', { name: SETTINGS_LABEL })).not.toBeInTheDocument();
  });
});
