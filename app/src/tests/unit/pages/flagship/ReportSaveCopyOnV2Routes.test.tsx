import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  pageResponse,
  policyItem,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import { COPY_ASSOCIATION_IDS } from '@/tests/fixtures/libs/flagship/reportCopyMocks';
import {
  reportPath,
  sharedReportPath,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/** app v3 after the switch: V3_API_ROUTES is 'v2'. */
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

const mockPush = vi.fn();

const OWNER_LINK = ASSOCIATION_IDS.REPORT;
const SHARED_TITLE = 'CTC to $3,600';
const SHARED_SOURCE_NOTE = 'From chat';
const SAVED_REPORTS_PATH = '/v2/user-reports';
const SAVED_REFORMS_PATH = '/v2/user-policies';
const SAVE_BUTTON = { name: /save to my reports/i };
const OPEN_COPY_BUTTON = { name: /in your reports/i };
const SAVE_FAILED_MESSAGE = 'Could not save the report. Try again.';

/** A user-report association of the reader's naming the economy report at `runId`. */
const readerReportOf = (id: string, runId: string) =>
  reportItem({
    id,
    report_id: V2_ECONOMY_REPORT_ID,
    current_run_id: runId,
    legacy_report_id: null,
  });

/**
 * The routes of someone else's user-report association naming the economy
 * report at its current run: its shared read, the reader's row by the
 * link's ID (not found: it isn't theirs), the reader's lists
 * (`readerReports`), and the creation of the reader's user-policy and
 * user-report associations, whose bodies `created` collects. With
 * `reportSaveAnswer`, creating the reader's user-report association gets
 * that answer instead (a failure, or one the test holds back).
 */
function stubSharedReportRoutes(
  readerReports: unknown[] = [],
  { reportSaveAnswer }: { reportSaveAnswer?: () => Response | Promise<Response> } = {}
) {
  const created: Record<string, Array<Record<string, unknown>>> = { reforms: [], reports: [] };
  const fetchStub = stubPublicApiFetch({
    ...V2_REPORT_PAGE_ROUTES,
    [sharedReportPath(OWNER_LINK)]: () =>
      jsonResponse(
        v2ItemEnvelope(
          sharedReportItem({
            report_id: V2_ECONOMY_REPORT_ID,
            current_run_id: V2_REPORT_RUN_ID,
            legacy_report_id: null,
            name: SHARED_TITLE,
            source_note: SHARED_SOURCE_NOTE,
          })
        )
      ),
    [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    [`${SAVED_REPORTS_PATH}/${OWNER_LINK}`]: () => errorResponse(404, 'Not found'),
    [SAVED_REPORTS_PATH]: async (_url, request) => {
      if (request.method === 'POST') {
        if (reportSaveAnswer) {
          return reportSaveAnswer();
        }
        const body = await request.json();
        created.reports.push(body);
        return itemResponse(
          reportItem({
            ...body,
            id: COPY_ASSOCIATION_IDS.COPY,
            legacy_report_id: null,
          }),
          201
        );
      }
      return pageResponse(readerReports);
    },
    [SAVED_REFORMS_PATH]: async (_url, request) => {
      if (request.method === 'POST') {
        const body = await request.json();
        created.reforms.push(body);
        return itemResponse(
          policyItem({
            id: COPY_ASSOCIATION_IDS.READER_REFORM,
            policy_id: body.policy_id,
            legacy_policy_id: null,
            name: body.name,
          }),
          201
        );
      }
      return pageResponse([]);
    },
  });
  return { fetchStub, created };
}

/**
 * Renders the page signed in at `link` and `search`. `openSearch` shows the
 * same page at another query string without unmounting it, as following a
 * link to another of the report's runs (`?run=`) does.
 */
function renderSignedIn(link: string, search = '') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const pageAt = (pageSearch: string) => (
    <AuthTestProvider value={signedInAuthValue()}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${link}`, search: pageSearch }}>
          <NavigationProvider value={{ push: mockPush, replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={link} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
  const { rerender } = render(pageAt(search));
  return { openSearch: (nextSearch: string) => rerender(pageAt(nextSearch)) };
}

describe('FlagshipReportPage on the API v2 routes: Save to my reports', () => {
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

  test('given the reader saves then their new user-report association names the same report and run, under their own user-policy association for its reform', async () => {
    // Given
    const user = userEvent.setup();
    const { created } = stubSharedReportRoutes();
    renderSignedIn(OWNER_LINK);

    // When
    await user.click(await screen.findByRole('button', SAVE_BUTTON));

    // Then
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(`/us/report/${COPY_ASSOCIATION_IDS.COPY}`)
    );
    expect(created.reforms).toEqual([
      expect.objectContaining({
        country_id: 'us',
        policy_id: V2_REFORM_POLICY_ID,
        name: SHARED_TITLE,
      }),
    ]);
    expect(created.reports).toEqual([
      expect.objectContaining({
        country_id: 'us',
        report_id: V2_ECONOMY_REPORT_ID,
        current_run_id: V2_REPORT_RUN_ID,
        user_policy_id: COPY_ASSOCIATION_IDS.READER_REFORM,
        name: SHARED_TITLE,
        source_note: SHARED_SOURCE_NOTE,
      }),
    ]);
  });

  test('given the link names another of the report’s runs then the copy names that run', async () => {
    // Given
    const user = userEvent.setup();
    const { created } = stubSharedReportRoutes();
    renderSignedIn(OWNER_LINK, `?run=${V2_OTHER_REPORT_RUN_ID}`);

    // When
    await user.click(await screen.findByRole('button', SAVE_BUTTON));

    // Then
    await waitFor(() => expect(created.reports).toHaveLength(1));
    expect(created.reports[0]).toEqual(
      expect.objectContaining({
        report_id: V2_ECONOMY_REPORT_ID,
        current_run_id: V2_OTHER_REPORT_RUN_ID,
      })
    );
  });

  test('given the reader already has a user-report association naming the same report and run then the cover says In your reports and opens it without saving another', async () => {
    // Given
    const user = userEvent.setup();
    const { created } = stubSharedReportRoutes([
      readerReportOf(COPY_ASSOCIATION_IDS.EARLIER_COPY, V2_REPORT_RUN_ID),
    ]);
    renderSignedIn(OWNER_LINK);

    // When
    await user.click(await screen.findByRole('button', OPEN_COPY_BUTTON));

    // Then
    expect(mockPush).toHaveBeenCalledWith(`/us/report/${COPY_ASSOCIATION_IDS.EARLIER_COPY}`);
    expect(created.reports).toHaveLength(0);
    expect(created.reforms).toHaveLength(0);
  });

  test('given the reader archived their copy of the report then the cover offers Save to my reports again, which saves a new copy and leaves the archived one archived', async () => {
    // Given: app v3 lists the archived copy nowhere, and API v2 lets a
    // person save a second user-report association naming the same report
    const user = userEvent.setup();
    const { created, fetchStub } = stubSharedReportRoutes([
      { ...readerReportOf(COPY_ASSOCIATION_IDS.EARLIER_COPY, V2_REPORT_RUN_ID), archived: true },
    ]);
    renderSignedIn(OWNER_LINK);

    // When
    await user.click(await screen.findByRole('button', SAVE_BUTTON));

    // Then
    await waitFor(() => expect(created.reports).toHaveLength(1));
    expect(created.reports[0]).toEqual(
      expect.objectContaining({ report_id: V2_ECONOMY_REPORT_ID, current_run_id: V2_REPORT_RUN_ID })
    );
    expect(screen.queryByRole('button', OPEN_COPY_BUTTON)).not.toBeInTheDocument();
    const patchRequests = fetchStub.mock.calls.filter(
      ([input, init]) => (input instanceof Request ? input.method : init?.method) === 'PATCH'
    );
    expect(patchRequests).toHaveLength(0);
  });

  test("given the reader's user-report association names another run of the same report then the cover still says In your reports and opens it", async () => {
    // Given: the reader's copy re-ran by itself since they saved it, as a
    // standard user's report does when its run is out of date
    const user = userEvent.setup();
    const { created } = stubSharedReportRoutes([
      readerReportOf(COPY_ASSOCIATION_IDS.EARLIER_COPY, V2_OTHER_REPORT_RUN_ID),
    ]);
    renderSignedIn(OWNER_LINK);

    // When
    await user.click(await screen.findByRole('button', OPEN_COPY_BUTTON));

    // Then
    expect(mockPush).toHaveBeenCalledWith(`/us/report/${COPY_ASSOCIATION_IDS.EARLIER_COPY}`);
    expect(screen.queryByRole('button', SAVE_BUTTON)).not.toBeInTheDocument();
    expect(created.reports).toHaveLength(0);
  });

  test("given the reader's save of one run failed then another run of the report offers Save to my reports without that failure", async () => {
    // Given
    const user = userEvent.setup();
    stubSharedReportRoutes([], { reportSaveAnswer: () => errorResponse(500, 'Server error') });
    const page = renderSignedIn(OWNER_LINK);
    await user.click(await screen.findByRole('button', SAVE_BUTTON));
    expect(await screen.findByText(SAVE_FAILED_MESSAGE)).toBeInTheDocument();

    // When: the reader follows a link to another of the report's runs
    page.openSearch(`?run=${V2_OTHER_REPORT_RUN_ID}`);

    // Then
    expect(await screen.findByRole('button', SAVE_BUTTON)).toBeEnabled();
    expect(screen.queryByText(SAVE_FAILED_MESSAGE)).not.toBeInTheDocument();

    // And back at the run whose save failed, the failure shows again
    page.openSearch('');
    expect(await screen.findByText(SAVE_FAILED_MESSAGE)).toBeInTheDocument();
  });

  test("given a save of one run still pending then another run of the report doesn't read Saving…, can't save until it ends, and doesn't show its failure", async () => {
    // Given
    const user = userEvent.setup();
    let answerSave: (answer: Response) => void = () => undefined;
    const heldSaveAnswer = new Promise<Response>((resolve) => {
      answerSave = resolve;
    });
    stubSharedReportRoutes([], { reportSaveAnswer: () => heldSaveAnswer });
    const page = renderSignedIn(OWNER_LINK);
    await user.click(await screen.findByRole('button', SAVE_BUTTON));
    expect(await screen.findByRole('button', { name: /saving/i })).toBeDisabled();

    // When: the reader follows a link to another of the report's runs
    page.openSearch(`?run=${V2_OTHER_REPORT_RUN_ID}`);

    // Then
    expect(await screen.findByRole('button', SAVE_BUTTON)).toBeDisabled();
    answerSave(errorResponse(500, 'Server error'));
    await waitFor(() => expect(screen.getByRole('button', SAVE_BUTTON)).toBeEnabled());
    expect(screen.queryByText(SAVE_FAILED_MESSAGE)).not.toBeInTheDocument();
  });
});
