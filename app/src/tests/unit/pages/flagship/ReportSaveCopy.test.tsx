import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { FlagshipReportData } from '@/hooks/useFlagshipReport';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  LEGACY_IDS,
  pageResponse,
  policyItem,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  seedDeductionMetadata,
  US_REGIONS,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { EXISTING_SIMULATIONS } from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';
import { COPY_ASSOCIATION_IDS } from '@/tests/fixtures/libs/flagship/reportCopyMocks';
import {
  EXEMPTION_SCHEDULE_POLICY,
  SCHEDULE_POLICY_ID,
  SCHEDULE_REPORT_2028,
} from '@/tests/fixtures/pages/flagship/sharedReportMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockUseFlagshipReport = vi.fn();
const mockCalcStatus = vi.fn();
const mockPush = vi.fn();

vi.mock('@/hooks/useFlagshipReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipReport')>()),
  useFlagshipReport: (apiReportId: string) => mockUseFlagshipReport(apiReportId),
}));

vi.mock('@/hooks/useCalculationStatus', () => ({
  useCalculationStatus: () => mockCalcStatus(),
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

const COMPLETE_RUN = {
  status: 'complete',
  isComplete: true,
  isError: false,
  result: createMockSocietyWideOutput(),
};

const OWNER_LINK = ASSOCIATION_IDS.REPORT;
const SHARED_TITLE = 'CTC to $3,600';
const SHARED_SOURCE_NOTE = 'From chat';
const SAVED_REPORTS_PATH = '/v2/user-reports';
const SAVED_REFORMS_PATH = '/v2/user-policies';
const SAVE_BUTTON = { name: /save to my reports/i };
const OPEN_COPY_BUTTON = { name: /in your reports/i };

/** Long enough for the page's lookups, started together, to have been answered. */
const SETTLE_MS = 200;

/** The phased reform's API v1 report, as a shared link loads it. */
function reportData(): FlagshipReportData {
  return {
    report: SCHEDULE_REPORT_2028,
    simulations: EXISTING_SIMULATIONS,
    policies: [EXEMPTION_SCHEDULE_POLICY],
    isLoading: false,
    error: null,
    notFound: false,
    failedPolicyIds: [],
    policiesChecked: true,
    missingParameters: [],
    retry: vi.fn(),
  };
}

/** The reader's new user-report association, as API v2 answers its creation. */
const copyItem = (overrides = {}) =>
  reportItem({
    id: COPY_ASSOCIATION_IDS.COPY,
    legacy_report_id: LEGACY_IDS.REPORT,
    user_policy_id: COPY_ASSOCIATION_IDS.READER_REFORM,
    name: SHARED_TITLE,
    source_note: SHARED_SOURCE_NOTE,
    ...overrides,
  });

interface SavedRoutesOptions {
  /** The reader owns the link's user-report association. */
  owner?: boolean;
  /** The reader's user-report associations, as their list answers. */
  readerReports?: unknown[];
  /** Whether the read of the reader's list fails, asked at each read. */
  listFails?: () => boolean;
  /** The size of the shared report's budget window; null for a single year. */
  sharedWindowYears?: number | null;
}

/**
 * The routes of a report someone shared: its shared read, the reader's
 * own row by the link's ID (not found unless they own it), their lists,
 * and the creation of their user-policy and user-report associations,
 * whose bodies `created` collects.
 */
function stubSharedReportRoutes({
  owner = false,
  readerReports = [],
  listFails = () => false,
  sharedWindowYears = null,
}: SavedRoutesOptions = {}) {
  const created: Record<string, unknown[]> = { reforms: [], reports: [] };
  const fetchStub = stubPublicApiFetch({
    [`/v2/shared-reports/${OWNER_LINK}`]: () =>
      itemResponse(
        sharedReportItem({
          name: SHARED_TITLE,
          source_note: SHARED_SOURCE_NOTE,
          budget_window_years: sharedWindowYears,
        })
      ),
    [`${SAVED_REPORTS_PATH}/${OWNER_LINK}`]: () =>
      owner ? itemResponse(reportItem()) : errorResponse(404, 'Not found'),
    [SAVED_REPORTS_PATH]: async (_url, request) => {
      if (request.method === 'POST') {
        created.reports.push(await request.json());
        return itemResponse(copyItem(), 201);
      }
      return listFails() ? errorResponse(500, 'Server error') : pageResponse(readerReports);
    },
    [SAVED_REFORMS_PATH]: async (_url, request) => {
      if (request.method === 'POST') {
        const body = await request.json();
        created.reforms.push(body);
        return itemResponse(
          policyItem({
            id: COPY_ASSOCIATION_IDS.READER_REFORM,
            legacy_policy_id: body.legacy_policy_id,
            name: body.name,
          }),
          201
        );
      }
      return pageResponse([]);
    },
    [`/v2/shared-reports/${COPY_ASSOCIATION_IDS.COPY}`]: () =>
      itemResponse(
        sharedReportItem({
          id: COPY_ASSOCIATION_IDS.COPY,
          name: SHARED_TITLE,
          source_note: SHARED_SOURCE_NOTE,
        })
      ),
    [`${SAVED_REPORTS_PATH}/${COPY_ASSOCIATION_IDS.COPY}`]: () => itemResponse(copyItem()),
  });
  return { fetchStub, created };
}

/** Opens a report link; sign-in off unless a session is given. */
function renderPage(link: string, auth?: AuthContextValue) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (
    <QueryClientProvider client={queryClient}>
      <NavigationProvider value={{ push: mockPush, replace: vi.fn(), back: vi.fn() }}>
        <FlagshipReportPage userReportId={link} />
      </NavigationProvider>
    </QueryClientProvider>
  );
  return render(auth ? <AuthTestProvider value={auth}>{page}</AuthTestProvider> : page);
}

/** Waits until the reader's own row by the link's ID has been read, and the page has settled. */
async function settledAfterOwnerCheck(fetchStub: ReturnType<typeof stubPublicApiFetch>) {
  await waitFor(() =>
    expect(requestsTo(fetchStub, `${SAVED_REPORTS_PATH}/${OWNER_LINK}`).length).toBeGreaterThan(0)
  );
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
}

describe('FlagshipReportPage: Save to my reports', () => {
  /**
   * The cover's rows: its title and details, then its actions' row, at least
   * as tall as a small button (32px) whether or not it holds one.
   */
  const COVER_ROWS = '1fr minmax(32px, min-content)';

  /** The cover's padding is the same on every side, and set. */
  function expectEvenCoverPadding(cover: HTMLElement | null) {
    expect(cover).not.toBeNull();
    const { paddingTop, paddingRight, paddingBottom, paddingLeft } = cover?.style ?? {};
    expect(paddingLeft).not.toBe('');
    expect([paddingTop, paddingRight, paddingBottom]).toEqual([
      paddingLeft,
      paddingLeft,
      paddingLeft,
    ]);
  }

  /**
   * The cover is a grid of two rows: its title and details in a column in
   * the first, the details 16px under the title and 8px apart from each
   * other, and the cover action alone in the
   * second, as tall as the action and never less than a small button. The
   * gap between the rows and
   * the cover's padding are the same, so the action sits as far from the
   * details as from the bottom and left edges.
   */
  function expectInCoverCorner(button: HTMLElement) {
    const title = screen.getByRole('heading', { level: 1 });
    const cover = title.closest('header');
    expect(cover).toHaveStyle({ display: 'grid', gridTemplateRows: COVER_ROWS });
    expectEvenCoverPadding(cover);
    expect(cover?.style.rowGap).toBe(cover?.style.paddingLeft);
    expect(cover?.children).toHaveLength(2);
    const [titleAndDetails, coverAction] = Array.from(cover?.children ?? []) as HTMLElement[];
    expect(titleAndDetails).toContainElement(title);
    expect(titleAndDetails).toHaveStyle({
      display: 'flex',
      flexDirection: 'column',
      alignContent: 'space-around',
    });
    expect(titleAndDetails.style.gap).toBe('8px');
    expect(title.style.marginBottom).toBe('8px');
    expect(coverAction).toContainElement(button);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    store.dispatch(clearMetadata());
    seedDeductionMetadata({ regions: US_REGIONS });
    mockCalcStatus.mockReturnValue(COMPLETE_RUN);
    mockUseFlagshipReport.mockReturnValue(reportData());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given a signed-in reader of someone else's report then the cover offers Save to my reports", async () => {
    // Given
    stubSharedReportRoutes();

    // When
    renderPage(OWNER_LINK, signedInAuthValue());

    // Then
    expect(await screen.findByRole('button', SAVE_BUTTON)).toBeEnabled();
  });

  test("given a reader of someone else's report then Save to my reports sits alone in the cover's bottom row, in its bottom left corner, as far from the details as from the bottom and left edges, with the details 16px under the title", async () => {
    // Given
    stubSharedReportRoutes();

    // When
    renderPage(OWNER_LINK, signedInAuthValue());

    // Then
    const saveButton = await screen.findByRole('button', SAVE_BUTTON);
    const populationAndYear = screen.getByText(/ · 2028$/);
    expectInCoverCorner(saveButton);
    expect(
      populationAndYear.compareDocumentPosition(saveButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(saveButton.parentElement).toHaveStyle('align-items: flex-start');
  });

  test("given the reader already has a copy then In your reports sits alone in the cover's bottom row, in its bottom left corner, as far from the details as from the bottom and left edges", async () => {
    // Given
    stubSharedReportRoutes({
      readerReports: [
        reportItem({
          id: COPY_ASSOCIATION_IDS.EARLIER_COPY,
          legacy_report_id: LEGACY_IDS.REPORT,
        }),
      ],
    });

    // When
    renderPage(OWNER_LINK, signedInAuthValue());

    // Then
    expectInCoverCorner(await screen.findByRole('button', OPEN_COPY_BUTTON));
  });

  test("given the owner opens their own report then it offers no Save to my reports, and the cover holds only its title and details, padded the same on every side, keeping the button's row empty at its height", async () => {
    // Given
    const { fetchStub } = stubSharedReportRoutes({ owner: true });

    // When
    renderPage(OWNER_LINK, signedInAuthValue());

    // Then
    const title = await screen.findByRole('heading', { name: SHARED_TITLE });
    await settledAfterOwnerCheck(fetchStub);
    expect(screen.queryByRole('button', SAVE_BUTTON)).not.toBeInTheDocument();
    const cover = title.closest('header');
    expect(cover?.children).toHaveLength(1);
    expect(cover?.firstElementChild).toContainElement(title);
    // The button's row stays, empty, at the button's height, so the owner's
    // cover is as tall as a reader's.
    expect(cover).toHaveStyle({ gridTemplateRows: COVER_ROWS });
    expect(cover?.style.rowGap).toBe(cover?.style.paddingLeft);
    expectEvenCoverPadding(cover);
  });

  test("given the reader saves then their own user-policy and user-report associations name the same reform and report, and the page moves to the copy's link", async () => {
    // Given
    const user = userEvent.setup();
    const { created } = stubSharedReportRoutes();
    renderPage(OWNER_LINK, signedInAuthValue());

    // When
    await user.click(await screen.findByRole('button', SAVE_BUTTON));

    // Then
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(`/us/report/${COPY_ASSOCIATION_IDS.COPY}`)
    );
    expect(created.reforms).toEqual([
      expect.objectContaining({
        country_id: 'us',
        legacy_policy_id: Number(SCHEDULE_POLICY_ID),
        name: SHARED_TITLE,
      }),
    ]);
    expect(created.reports).toEqual([
      expect.objectContaining({
        country_id: 'us',
        legacy_report_id: LEGACY_IDS.REPORT,
        user_policy_id: COPY_ASSOCIATION_IDS.READER_REFORM,
        name: SHARED_TITLE,
        source_note: SHARED_SOURCE_NOTE,
      }),
    ]);
    expect(created.reports[0]).not.toHaveProperty('baseline_user_policy_id');
  });

  test("given the reader saved a copy then the copy's page says it was saved to their reports", async () => {
    // Given
    const user = userEvent.setup();
    stubSharedReportRoutes();
    const { unmount } = renderPage(OWNER_LINK, signedInAuthValue());
    await user.click(await screen.findByRole('button', SAVE_BUTTON));
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    unmount();

    // When: the page the save moved to
    renderPage(COPY_ASSOCIATION_IDS.COPY, signedInAuthValue());

    // Then
    expect(await screen.findByText(/saved to your reports/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', SAVE_BUTTON)).not.toBeInTheDocument();
  });

  test('given the reader opened another report since saving then their copy no longer says it was saved', async () => {
    // Given: saved, and the copy's page showed the confirmation
    const user = userEvent.setup();
    stubSharedReportRoutes();
    const sharedPage = renderPage(OWNER_LINK, signedInAuthValue());
    await user.click(await screen.findByRole('button', SAVE_BUTTON));
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    sharedPage.unmount();
    const copyPage = renderPage(COPY_ASSOCIATION_IDS.COPY, signedInAuthValue());
    expect(await screen.findByText(/saved to your reports/i)).toBeInTheDocument();
    copyPage.unmount();
    const otherPage = renderPage(OWNER_LINK, signedInAuthValue());
    expect(await screen.findByRole('heading', { name: SHARED_TITLE })).toBeInTheDocument();
    otherPage.unmount();

    // When: the copy is opened again
    renderPage(COPY_ASSOCIATION_IDS.COPY, signedInAuthValue());

    // Then
    expect(await screen.findByRole('heading', { name: SHARED_TITLE })).toBeInTheDocument();
    expect(screen.queryByText(/saved to your reports/i)).not.toBeInTheDocument();
  });

  test("given the reader's user-report associations can't be read then the cover offers no Save to my reports, and Try again reads them again", async () => {
    // Given: a copy they may already have can't be looked for
    const user = userEvent.setup();
    let listFails = true;
    stubSharedReportRoutes({ listFails: () => listFails });
    renderPage(OWNER_LINK, signedInAuthValue());
    const tryAgain = await screen.findByRole('button', { name: /try again/i });
    expect(screen.queryByRole('button', SAVE_BUTTON)).not.toBeInTheDocument();

    // When
    listFails = false;
    await user.click(tryAgain);

    // Then
    expect(await screen.findByRole('button', SAVE_BUTTON)).toBeEnabled();
  });

  test('given the reader already has a user-report association naming the same report then the cover says In your reports and opens it without saving another', async () => {
    // Given
    const user = userEvent.setup();
    const { created } = stubSharedReportRoutes({
      readerReports: [
        reportItem({
          id: COPY_ASSOCIATION_IDS.EARLIER_COPY,
          legacy_report_id: LEGACY_IDS.REPORT,
        }),
      ],
    });
    renderPage(OWNER_LINK, signedInAuthValue());

    // When
    await user.click(await screen.findByRole('button', OPEN_COPY_BUTTON));

    // Then
    expect(mockPush).toHaveBeenCalledWith(`/us/report/${COPY_ASSOCIATION_IDS.EARLIER_COPY}`);
    expect(created.reports).toHaveLength(0);
    expect(created.reforms).toHaveLength(0);
  });

  test("given the reader's only user-report association naming the same API v1 report is a single year then a 10-year budget window still offers Save to my reports", async () => {
    // Given: API v1 reuses the window's first-year report for a single year
    stubSharedReportRoutes({
      sharedWindowYears: 10,
      readerReports: [
        reportItem({
          id: COPY_ASSOCIATION_IDS.EARLIER_COPY,
          legacy_report_id: LEGACY_IDS.REPORT,
          budget_window_years: null,
        }),
      ],
    });

    // When
    renderPage(OWNER_LINK, signedInAuthValue());

    // Then
    expect(await screen.findByRole('button', SAVE_BUTTON)).toBeEnabled();
    expect(screen.queryByRole('button', OPEN_COPY_BUTTON)).not.toBeInTheDocument();
  });

  test('given a signed-out reader in the US then the cover offers Save to my reports too', async () => {
    // Given: their saved work belongs to this browser's unauthenticated user
    stubSharedReportRoutes();

    // When
    renderPage(OWNER_LINK, makeAuthValue());

    // Then
    expect(await screen.findByRole('button', SAVE_BUTTON)).toBeEnabled();
  });

  test("given sign-in is off then someone else's report link offers no Save to my reports", async () => {
    // Given: with no accounts, saved work stays in this browser
    stubSharedReportRoutes();

    // When
    renderPage(OWNER_LINK);

    // Then
    expect(await screen.findByRole('heading', { name: SHARED_TITLE })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(screen.queryByRole('button', SAVE_BUTTON)).not.toBeInTheDocument();
  });
});
