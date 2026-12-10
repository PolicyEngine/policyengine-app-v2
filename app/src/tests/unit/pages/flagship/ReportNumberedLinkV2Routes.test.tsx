import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { FlagshipReportData } from '@/hooks/useFlagshipReport';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { saveReportMeta } from '@/libs/flagship/runReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { V2_ECONOMY_REPORT_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { LEGACY_IDS, pageResponse, reportItem } from '@/tests/fixtures/api/v2UserMocks';
import {
  EXISTING_REPORT,
  EXISTING_SIMULATIONS,
} from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

const mockUseFlagshipReport = vi.fn();

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useFlagshipReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipReport')>()),
  useFlagshipReport: (apiReportId: string) => mockUseFlagshipReport(apiReportId),
}));

/** A v1 report the page reads has finished its run; with none read, nothing has run. */
vi.mock('@/hooks/useCalculationStatus', () => ({
  useCalculationStatus: (reportId: string) =>
    reportId
      ? {
          status: 'complete',
          isComplete: true,
          isError: false,
          result: createMockSocietyWideOutput(),
        }
      : { status: 'initializing', isComplete: false, isError: false, result: null },
}));

vi.mock('@/api/metadata', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/metadata')>()),
  fetchMetadata: () => new Promise(() => {}),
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

const NUMBERED_LINK = String(LEGACY_IDS.REPORT);

/** A parameter the model no longer has. */
const REMOVED_PARAMETER = 'gov.irs.credits.removed_credit.amount';

const SAVED_REPORTS_PATH = '/v2/user-reports';

/** Long enough for the page to render what the row it read allows. */
const ROW_SETTLE_MS = 200;

/** Where the v1 report page keeps the budget-window years asked for, per link. */
const REQUESTED_YEARS_KEY_PREFIX = 'pe-flagship-report-years-';

const requestedYearsKeys = () =>
  Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter((key) =>
    key?.startsWith(REQUESTED_YEARS_KEY_PREFIX)
  );

function reportData(overrides: Partial<FlagshipReportData> = {}): FlagshipReportData {
  return {
    report: undefined,
    simulations: [],
    policies: [],
    isLoading: false,
    error: null,
    notFound: false,
    failedPolicyIds: [],
    policiesChecked: true,
    missingParameters: [],
    retry: vi.fn(),
    ...overrides,
  };
}

function renderSignedIn(link: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AuthTestProvider value={signedInAuthValue()}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${link}`, search: '?tab=economy' }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={link} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
}

describe('FlagshipReportPage on the v2 routes, a numbered link not yet migrated', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    store.dispatch(clearMetadata());
    mockUseFlagshipReport.mockImplementation((apiReportId: string) =>
      apiReportId
        ? reportData({ report: EXISTING_REPORT, simulations: EXISTING_SIMULATIONS })
        : reportData()
    );
    stubPublicApiFetch();
    // The report was run in this browser with a three-year window.
    saveReportMeta(NUMBERED_LINK, {
      title: 'Bigger CTC',
      sourceNote: '',
      createdAt: '2026-10-20T10:00:00Z',
      budgetWindow: { startYear: 2026, windowSize: 3 },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a signed-in reader then the years asked for stay out of this browser's storage", async () => {
    // Given
    const user = userEvent.setup();
    renderSignedIn(NUMBERED_LINK);

    // When: another year of the window is asked for
    await user.click(await screen.findByRole('tab', { name: /^2027,/ }));

    // Then: a signed-in session writes nothing to this browser's storage
    expect(screen.getByRole('tab', { name: /^2027,/ })).toHaveAttribute('aria-selected', 'true');
    expect(requestedYearsKeys()).toEqual([]);
  });

  test("given the reader's saved row the migration also linked to a v2 report then no transfer is offered", async () => {
    // Given: the v1 report sets a parameter the model no longer has, and the
    // reader's row names both it and the v2 report it was migrated to
    mockUseFlagshipReport.mockImplementation((apiReportId: string) =>
      apiReportId
        ? reportData({
            report: EXISTING_REPORT,
            simulations: EXISTING_SIMULATIONS,
            missingParameters: [REMOVED_PARAMETER],
          })
        : reportData()
    );
    const fetchStub = stubPublicApiFetch({
      [SAVED_REPORTS_PATH]: () => pageResponse([reportItem({ report_id: V2_ECONOMY_REPORT_ID })]),
    });

    // When
    renderSignedIn(NUMBERED_LINK);

    // Then: once the row is read, no transfer opens for it (it is for rows naming only a v1 report)
    await waitFor(() =>
      expect(requestsTo(fetchStub, SAVED_REPORTS_PATH).length).toBeGreaterThan(0)
    );
    await new Promise((resolve) => setTimeout(resolve, ROW_SETTLE_MS));
    expect(
      screen.queryByRole('dialog', { name: 'This report uses parameters the model no longer has' })
    ).not.toBeInTheDocument();
  });
});

/** What the report page says of a link that no longer opens. */
const OLD_LINK_MESSAGE = /This is an old report link, which no longer opens/;

function renderNumberedLink(authValue: AuthContextValue) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AuthTestProvider value={authValue}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${NUMBERED_LINK}`, search: '' }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={NUMBERED_LINK} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
}

describe('FlagshipReportPage on the v2 routes, a numbered link where accounts exist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    store.dispatch(clearMetadata());
    mockUseFlagshipReport.mockImplementation((apiReportId: string) =>
      apiReportId
        ? reportData({ report: EXISTING_REPORT, simulations: EXISTING_SIMULATIONS })
        : reportData()
    );
    stubPublicApiFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a signed-in reader then the page says the old link no longer opens', async () => {
    // When
    renderNumberedLink(signedInAuthValue());

    // Then
    expect(await screen.findByText(OLD_LINK_MESSAGE)).toBeInTheDocument();
  });

  test('given a signed-in reader then the API v1 report the link names is never read', async () => {
    // When
    renderNumberedLink(signedInAuthValue());
    await screen.findByText(OLD_LINK_MESSAGE);

    // Then
    expect(mockUseFlagshipReport).not.toHaveBeenCalledWith(NUMBERED_LINK);
  });

  test('given a signed-out reader then the page says the old link no longer opens', async () => {
    // When: signed out in the US, saved work still goes to the account of this browser's user
    renderNumberedLink(makeAuthValue());

    // Then
    expect(await screen.findByText(OLD_LINK_MESSAGE)).toBeInTheDocument();
  });

  test('given sign-in turned off then the link opens the API v1 report it names', async () => {
    // When: without accounts a report is saved only in this browser, and its link is its number
    renderNumberedLink(makeAuthValue({ status: 'disabled' }));

    // Then
    await waitFor(() => expect(mockUseFlagshipReport).toHaveBeenCalledWith(NUMBERED_LINK));
    expect(screen.queryByText(OLD_LINK_MESSAGE)).not.toBeInTheDocument();
  });
});
