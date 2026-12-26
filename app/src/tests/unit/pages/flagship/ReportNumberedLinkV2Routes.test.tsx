import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { LEGACY_IDS } from '@/tests/fixtures/api/v2UserMocks';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';
import {
  metaFromRunBridge,
  REPORT_META_KEY,
} from '@/tests/fixtures/libs/flagship/reportSchemaMocks';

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

/** An API v1 report's number, as an old link names it. */
const NUMBERED_LINK = String(LEGACY_IDS.REPORT);

/** API v1's route for the report the link names. */
const NUMBERED_REPORT_PATH = `/us/report/${NUMBERED_LINK}`;

/** The message production shows for a link that no longer opens (ReportUnresolvable). */
const OLD_LINK_MESSAGE = /old report link, which no longer opens/i;

/** What the page says when this browser's stored details for a report can't be read. */
const UNREADABLE_DETAILS_HEADING = "Could not read this report's saved details";

function renderPage(link: string, auth: AuthContextValue) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AuthTestProvider value={auth}>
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

describe('FlagshipReportPage on the v2 routes, a numbered link where accounts exist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    store.dispatch(clearMetadata());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a signed-in reader then it says the report is not found and that old links no longer open', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderPage(NUMBERED_LINK, signedInAuthValue());

    // Then
    expect(await screen.findByText('Report not found.')).toBeInTheDocument();
    expect(screen.getByText(OLD_LINK_MESSAGE)).toBeInTheDocument();
    expect(requestsTo(fetchStub, NUMBERED_REPORT_PATH)).toHaveLength(0);
  });

  test("given a signed-out reader, this browser's unauthenticated user, then it says the report is not found and that old links no longer open", async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderPage(NUMBERED_LINK, makeAuthValue());

    // Then
    expect(await screen.findByText('Report not found.')).toBeInTheDocument();
    expect(screen.getByText(OLD_LINK_MESSAGE)).toBeInTheDocument();
    expect(requestsTo(fetchStub, NUMBERED_REPORT_PATH)).toHaveLength(0);
  });

  test("given details this browser stored for the report that it can't read then it still says old links no longer open", async () => {
    // Given: this browser ran the report before accounts existed, and the
    // details it stored for the report's number are damaged
    localStorage.setItem(
      REPORT_META_KEY,
      JSON.stringify({ [NUMBERED_LINK]: { ...metaFromRunBridge, title: 42 } })
    );
    stubPublicApiFetch();

    // When
    renderPage(NUMBERED_LINK, signedInAuthValue());

    // Then: no offer to open the report without its details, as it doesn't open
    expect(await screen.findByText('Report not found.')).toBeInTheDocument();
    expect(screen.getByText(OLD_LINK_MESSAGE)).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: UNREADABLE_DETAILS_HEADING })
    ).not.toBeInTheDocument();
  });
});
