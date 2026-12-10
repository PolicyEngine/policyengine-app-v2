import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { FlagshipReportData } from '@/hooks/useFlagshipReport';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { LEGACY_IDS } from '@/tests/fixtures/api/v2UserMocks';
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

/** App v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useFlagshipReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipReport')>()),
  useFlagshipReport: (apiReportId: string) => mockUseFlagshipReport(apiReportId),
}));

/** An API v1 report the page reads has finished its run; with none read, nothing has run. */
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

describe('FlagshipReportPage on the API v2 routes, a numbered link', () => {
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

  test('given a signed-in reader then the page says the old link no longer opens, and reads no API v1 report', async () => {
    // When
    renderNumberedLink(signedInAuthValue());

    // Then: no API v1 report is read, on the first render or once the page settles
    expect(mockUseFlagshipReport).not.toHaveBeenCalledWith(NUMBERED_LINK);
    expect(await screen.findByText(OLD_LINK_MESSAGE)).toBeInTheDocument();
    expect(mockUseFlagshipReport).not.toHaveBeenCalledWith(NUMBERED_LINK);
  });

  test('given a signed-out reader then the page says the old link no longer opens, and reads no API v1 report', async () => {
    // When: signed out in the US, saved work still goes to the account of this browser's user
    renderNumberedLink(makeAuthValue());

    // Then: no API v1 report is read, on the first render or once the page settles
    expect(mockUseFlagshipReport).not.toHaveBeenCalledWith(NUMBERED_LINK);
    expect(await screen.findByText(OLD_LINK_MESSAGE)).toBeInTheDocument();
    expect(mockUseFlagshipReport).not.toHaveBeenCalledWith(NUMBERED_LINK);
  });

  test('given sign-in turned off then the link opens the API v1 report it names', async () => {
    // When: without accounts, a report saved only in this browser before the switch
    // has its API v1 report number as its link
    renderNumberedLink(makeAuthValue({ status: 'disabled' }));

    // Then
    expect(await screen.findByRole('tab', { name: 'Overview' })).toBeInTheDocument();
    expect(mockUseFlagshipReport).toHaveBeenCalledWith(NUMBERED_LINK);
    expect(screen.queryByText(OLD_LINK_MESSAGE)).not.toBeInTheDocument();
  });
});
