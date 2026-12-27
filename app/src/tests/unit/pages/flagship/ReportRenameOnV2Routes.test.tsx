import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { UNAUTHENTICATED_USER_HEADER } from '@/api/v2UserClient';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { getBrowserUserId } from '@/libs/auth/browserUser';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  requestsSent,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  pageResponse,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import { RENAMED_REPORT_TITLE } from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';
import {
  catalogWithCtc,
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

/** No validation pin is saved: the only write these tests look for is the rename. */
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

const SAVED_REPORTS_PATH = '/v2/user-reports';
const OWN_ROW_PATH = `${SAVED_REPORTS_PATH}/${ASSOCIATION_IDS.REPORT}`;
/** The saved report's name before the rename, as its owner gave it. */
const SAVED_REPORT_NAME = sharedReportItem().name ?? '';

interface RenderedPage {
  navigation: { push: ReturnType<typeof vi.fn>; replace: ReturnType<typeof vi.fn> };
}

/** Opens a report link; without `auth`, sign-in is off and reports are saved only in this browser. */
function renderPage(
  link: string,
  { search = '', auth }: { search?: string; auth?: AuthContextValue }
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const page = (
    <QueryClientProvider client={queryClient}>
      <LocationProvider value={{ pathname: `/us/report/${link}`, search }}>
        <NavigationProvider value={navigation}>
          <FlagshipReportPage userReportId={link} />
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
  render(auth ? <AuthTestProvider value={auth}>{page}</AuthTestProvider> : page);
  return { navigation } satisfies RenderedPage;
}

/** Opens Modify reform once its rows have loaded, and types a new name in "Reform name". */
async function renameInAdjustPanel(user: ReturnType<typeof userEvent.setup>) {
  // The cover shows before the results, so its title doesn't say they have loaded.
  await screen.findByRole('table', { name: 'Policy changes' });
  await user.click(await screen.findByRole('button', { name: /open modify reform/i }));
  await screen.findByRole('button', { name: /^remove /i });
  const field = screen.getByRole('textbox', { name: 'Reform name' });
  await user.clear(field);
  await user.type(field, RENAMED_REPORT_TITLE);
}

/** The requests the page sent after the first `count`, other than reads. */
const writesAfter = (fetchStub: ReturnType<typeof stubPublicApiFetch>, count: number) =>
  requestsSent(fetchStub)
    .slice(count)
    .filter((request) => !request.startsWith('GET '));

/** A PATCH the owner's row received: its body and headers. */
interface SentPatch {
  body: unknown;
  headers: Headers;
}

/**
 * The routes of the owner's saved report of the economy report. Its row
 * answers its owner, and records each PATCH. Once renamed, the page's
 * reads of the row are held, so the name it shows is the one the rename
 * put in its cached reads.
 */
function ownSavedReportRoutes(patches: SentPatch[]): Record<string, RouteHandler> {
  const ownRow = reportItem({
    report_id: V2_ECONOMY_REPORT_ID,
    current_run_id: V2_REPORT_RUN_ID,
    legacy_report_id: null,
    name: SAVED_REPORT_NAME,
  });
  const heldOnceRenamed = (answer: () => Response) => () =>
    patches.length > 0 ? new Promise<Response>(() => undefined) : answer();
  return {
    ...V2_REPORT_PAGE_ROUTES,
    '/v2/model-catalog/parameters': catalogWithCtc,
    [sharedReportPath(ASSOCIATION_IDS.REPORT)]: heldOnceRenamed(() =>
      jsonResponse(
        v2ItemEnvelope(
          sharedReportItem({
            report_id: V2_ECONOMY_REPORT_ID,
            current_run_id: V2_REPORT_RUN_ID,
            legacy_report_id: null,
          })
        )
      )
    ),
    [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    [SAVED_REPORTS_PATH]: () => pageResponse([]),
    [OWN_ROW_PATH]: async (_url, request) => {
      if (request.method === 'PATCH') {
        const body = await request.clone().json();
        patches.push({ body, headers: request.headers });
        return itemResponse({ ...ownRow, ...body });
      }
      return heldOnceRenamed(() => itemResponse(ownRow))();
    },
  };
}

describe('FlagshipReportPage on the v2 routes, a name-only Save (finding 74)', () => {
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

  test('given its owner, signed in, changes only the name then Save sends only name in PATCH /v2/user-reports/{id}, starts no report, and the cover shows the new name at the same address', async () => {
    // Given
    const patches: SentPatch[] = [];
    const fetchStub = stubPublicApiFetch(ownSavedReportRoutes(patches));
    const user = userEvent.setup();
    const { navigation } = renderPage(ASSOCIATION_IDS.REPORT, { auth: signedInAuthValue() });
    await screen.findByRole('heading', { level: 1, name: SAVED_REPORT_NAME });
    await renameInAdjustPanel(user);
    const sentBefore = fetchStub.mock.calls.length;

    // When
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Then: one write, of the name alone
    expect(
      await screen.findByRole('heading', { level: 1, name: RENAMED_REPORT_TITLE })
    ).toBeInTheDocument();
    expect(patches.map((patch) => patch.body)).toEqual([{ name: RENAMED_REPORT_TITLE }]);
    expect(writesAfter(fetchStub, sentBefore)).toEqual([`PATCH ${OWN_ROW_PATH}`]);
    expect(navigation.push).not.toHaveBeenCalled();
    expect(navigation.replace).not.toHaveBeenCalled();
    // The panel stays open at the new name, with nothing left to save.
    expect(screen.getByRole('textbox', { name: 'Reform name' })).toHaveValue(RENAMED_REPORT_TITLE);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test("given the signed-out browser user's own report then Save sends the same request as that browser user", async () => {
    // Given
    const patches: SentPatch[] = [];
    const fetchStub = stubPublicApiFetch(ownSavedReportRoutes(patches));
    const user = userEvent.setup();
    renderPage(ASSOCIATION_IDS.REPORT, { auth: makeAuthValue() });
    await screen.findByRole('heading', { level: 1, name: SAVED_REPORT_NAME });
    await renameInAdjustPanel(user);
    const sentBefore = fetchStub.mock.calls.length;

    // When
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Then
    expect(
      await screen.findByRole('heading', { level: 1, name: RENAMED_REPORT_TITLE })
    ).toBeInTheDocument();
    expect(patches.map((patch) => patch.body)).toEqual([{ name: RENAMED_REPORT_TITLE }]);
    expect(patches[0].headers.get(UNAUTHENTICATED_USER_HEADER)).toBe(getBrowserUserId());
    expect(patches[0].headers.get('Authorization')).toBeNull();
    expect(writesAfter(fetchStub, sentBefore)).toEqual([`PATCH ${OWN_ROW_PATH}`]);
  });

  test("given a report saved only in this browser then Save changes only its record, sends no request, and the address keeps the report's ID and ?run=", async () => {
    // Given: sign-in off, and this browser's record of the report's run
    const fetchStub = stubPublicApiFetch({
      ...V2_REPORT_PAGE_ROUTES,
      '/v2/model-catalog/parameters': catalogWithCtc,
      [reportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ItemEnvelope(v2EconomyReport())),
    });
    const browserStore = new LocalStorageFlagshipReportStore('v2');
    const record = await browserStore.create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
      title: 'Browser report',
      sourceNote: null,
      year: '2026',
    });
    const user = userEvent.setup();
    const { navigation } = renderPage(V2_ECONOMY_REPORT_ID, {
      search: `?run=${V2_REPORT_RUN_ID}`,
    });
    await screen.findByRole('heading', { level: 1, name: 'Browser report' });
    await renameInAdjustPanel(user);
    const sentBefore = fetchStub.mock.calls.length;

    // When
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Then: the record has the new name and keeps its date, its report and its run
    expect(
      await screen.findByRole('heading', { level: 1, name: RENAMED_REPORT_TITLE })
    ).toBeInTheDocument();
    const [renamed, ...others] = await browserStore.findMine('us');
    expect(others).toEqual([]);
    expect(renamed).toMatchObject({
      id: record.id,
      title: RENAMED_REPORT_TITLE,
      createdAt: record.createdAt,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(requestsSent(fetchStub).slice(sentBefore)).toEqual([]);
    expect(navigation.push).not.toHaveBeenCalled();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  test("given its owner's own record could not be read and only the name changed then the button reads Save, disabled, and nothing runs", async () => {
    // Given: the owner's row answers with a server error, so whose report this is isn't known
    const fetchStub = stubPublicApiFetch({
      ...ownSavedReportRoutes([]),
      [OWN_ROW_PATH]: () => errorResponse(500, 'Server error'),
    });
    const user = userEvent.setup();
    const { navigation } = renderPage(ASSOCIATION_IDS.REPORT, { auth: signedInAuthValue() });
    await screen.findByRole('heading', { level: 1, name: SAVED_REPORT_NAME });
    // After the read's one retry, the page says it could not check.
    expect(
      await screen.findByText(
        'Could not check whether this saved report is yours',
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    const sentBefore = fetchStub.mock.calls.length;

    // When
    await renameInAdjustPanel(user);

    // Then: neither a rename nor a new report under the new name
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    expect(screen.queryByRole('button', { name: 'Save and recompute' })).not.toBeInTheDocument();
    expect(writesAfter(fetchStub, sentBefore)).toEqual([]);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  test("given a reader of someone else's link changes only the name then the button reads Save and recompute", async () => {
    // Given: the link's row is another user's, which the reader can't read as theirs
    stubPublicApiFetch({
      ...ownSavedReportRoutes([]),
      [OWN_ROW_PATH]: () => errorResponse(404, 'Not found'),
    });
    const user = userEvent.setup();
    renderPage(ASSOCIATION_IDS.REPORT, { auth: signedInAuthValue() });
    await screen.findByRole('heading', { level: 1, name: SAVED_REPORT_NAME });

    // When
    await renameInAdjustPanel(user);

    // Then
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save and recompute' })).toBeEnabled()
    );
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
