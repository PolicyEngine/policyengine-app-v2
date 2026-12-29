import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, renderWithCountry, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import ReformsPage from '@/pages/flagship/Reforms.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  holdFirstRequest,
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  v2ItemsEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import {
  CURRENT_LAW_HOUSEHOLD_RECORD,
  CURRENT_LAW_RECORD,
  CURRENT_LAW_TEXT,
  currentLawReport,
  currentLawReportRoutes,
  DELETED_REFORM_RECORD,
} from '@/tests/fixtures/components/flagship/currentLawReportsMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import type { Reform } from '@/types/ingredients/Reform';

/** App v3 on API v2: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

const mockFindReforms = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindReforms }),
}));

/** The person's saved reports, which "Archive" changes. */
let savedReports: FlagshipReportRecord[] = [];
vi.mock('@/api/flagshipReportStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/flagshipReportStore')>()),
  getFlagshipReportStore: () => ({
    findMine: async () => savedReports,
    update: async (reportId: string, changes: Partial<FlagshipReportRecord>) => {
      savedReports = savedReports.map((report) =>
        report.id === reportId ? { ...report, ...changes } : report
      );
      return savedReports.find((report) => report.id === reportId);
    },
  }),
}));

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: vi.fn(), isRunning: false, error: null }),
}));

vi.mock('@/api/billFeed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/billFeed')>()),
  fetchTrackerBills: async () => [],
}));

const SAVED_REFORM: Reform = {
  id: '72727272-7272-4727-8727-727272727272',
  countryId: 'us',
  label: 'A larger standard deduction',
  parameters: [],
  baseline: 'current-law',
  provenance: { source: 'manual' },
  updatedAt: '2026-08-01T00:00:00Z',
};

const NO_SAVED_REFORMS = 'No saved reforms yet.';
const NO_MATCH = 'No reforms match.';

/** The paths API v2 is asked for each report by, at its saved run. */
const SOCIETY_WIDE_REPORT_PATH = `/v2/reports/${V2_ECONOMY_REPORT_ID}`;
const HOUSEHOLD_REPORT_PATH = `/v2/reports/${V2_HOUSEHOLD_REPORT_IDS.REPORT}`;

function renderPage(path = '/us/reforms?filter=yours', queryClient = testQueryClient()) {
  return renderWithCountry(
    <QueryClientProvider client={queryClient}>
      <ReformsPage />
    </QueryClientProvider>,
    'us',
    path
  );
}

/** Opens Your library with these saved reports, once its reforms are read. */
async function openLibrary(
  reports: FlagshipReportRecord[],
  reforms: Reform[] = [SAVED_REFORM],
  queryClient?: QueryClient
) {
  savedReports = reports;
  mockFindReforms.mockResolvedValue(reforms);
  const view = renderPage(undefined, queryClient);
  await screen.findByText(reforms.length > 0 ? reforms[0].label! : NO_SAVED_REFORMS);
  return view;
}

/** Waits until this many of the page's reads have no answer yet. */
const waitForReadsLeft = (queryClient: QueryClient, count: number) =>
  waitFor(() => expect(queryClient.isFetching()).toBe(count));

/** Reads the person's reports again, as when the window is shown again: now these. */
async function reportsBecome(queryClient: QueryClient, reports: FlagshipReportRecord[]) {
  savedReports = reports;
  await act(() => queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all }));
}

const findCurrentLawRow = () => screen.findByRole('listitem', { name: CURRENT_LAW_TEXT.NAME });
const queryCurrentLawRow = () => screen.queryByRole('listitem', { name: CURRENT_LAW_TEXT.NAME });

/** Opens the "Current law" row, and answers its list of reports. */
async function openCurrentLaw(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(await findCurrentLawRow()).getByRole('button', { name: /^Current law/ }));
  return screen.findByRole('region', { name: CURRENT_LAW_TEXT.LIST });
}

const reportRows = (list: HTMLElement) => list.querySelectorAll('[data-report-row]');

describe('ReformsPage, reports that name no saved reform', () => {
  beforeEach(async () => {
    stubPublicApiFetch(currentLawReportRoutes());
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given such reports then Your library lists Current law first, with their count, last run and newest status', async () => {
    // When
    await openLibrary([
      DELETED_REFORM_RECORD,
      CURRENT_LAW_HOUSEHOLD_RECORD,
      { ...CURRENT_LAW_HOUSEHOLD_RECORD, id: 'archived-report', archived: true },
      { ...DELETED_REFORM_RECORD, id: 'reform-report', reformId: SAVED_REFORM.id },
    ]);

    // Then: the archived report and the saved reform's own aren't counted
    const row = await findCurrentLawRow();
    expect(screen.getAllByRole('listitem')[0]).toBe(row);
    expect(row).toHaveTextContent('No reform · 2 reports · Last run Dec 26, 2026');
    expect(await within(row).findByText('Done')).toBeInTheDocument();
    expect(within(row).getAllByRole('button')).toHaveLength(1);
  });

  test('given one such report then the row counts one report, and given it is archived then there is no row', async () => {
    // When
    const { unmount } = await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD]);

    // Then
    expect(await findCurrentLawRow()).toHaveTextContent('No reform · 1 report · ');

    // When: the same library once the report is archived, beside a saved reform's report
    unmount();
    await openLibrary([
      { ...CURRENT_LAW_HOUSEHOLD_RECORD, archived: true },
      { ...DELETED_REFORM_RECORD, reformId: SAVED_REFORM.id },
    ]);

    // Then: the reform's own report has loaded, and Current law isn't listed
    expect(await screen.findByText(/^Last run/)).toBeInTheDocument();
    expect(queryCurrentLawRow()).not.toBeInTheDocument();
  });

  test('given a society-wide report of current law alone then it is not counted, and no list shows it', async () => {
    // Given
    const user = userEvent.setup();

    // When: it is the newest of the person's reports
    await openLibrary([CURRENT_LAW_RECORD, CURRENT_LAW_HOUSEHOLD_RECORD, DELETED_REFORM_RECORD]);

    // Then
    expect(await findCurrentLawRow()).toHaveTextContent(
      'No reform · 2 reports · Last run Dec 26, 2026'
    );

    // When
    const list = await openCurrentLaw(user);

    // Then
    expect(await within(list).findByText('2026 household report')).toBeInTheDocument();
    expect(await within(list).findByText('2027 report')).toBeInTheDocument();
    expect(reportRows(list)).toHaveLength(2);
  });

  test('given only a society-wide report of current law alone then Current law is not listed', async () => {
    // Given
    const fetchStub = stubPublicApiFetch(currentLawReportRoutes());
    const queryClient = testQueryClient();

    // When
    await openLibrary([CURRENT_LAW_RECORD], [], queryClient);
    await waitFor(() => expect(requestsTo(fetchStub, SOCIETY_WIDE_REPORT_PATH)).toHaveLength(1));
    await waitForReadsLeft(queryClient, 0);

    // Then
    expect(queryCurrentLawRow()).not.toBeInTheDocument();
    expect(screen.getByText(NO_SAVED_REFORMS)).toBeInTheDocument();
  });

  test('given a report not read yet then Current law is listed only once it is', async () => {
    // Given
    const routes = currentLawReportRoutes();
    const household = holdFirstRequest({
      first: routes[HOUSEHOLD_REPORT_PATH],
      later: routes[HOUSEHOLD_REPORT_PATH],
    });
    const fetchStub = stubPublicApiFetch({ ...routes, [HOUSEHOLD_REPORT_PATH]: household.handler });
    const queryClient = testQueryClient();

    // When: every other read is answered
    await openLibrary(
      [CURRENT_LAW_HOUSEHOLD_RECORD, DELETED_REFORM_RECORD],
      [SAVED_REFORM],
      queryClient
    );
    await waitFor(() => expect(requestsTo(fetchStub, HOUSEHOLD_REPORT_PATH)).toHaveLength(1));
    await waitForReadsLeft(queryClient, 1);

    // Then
    expect(queryCurrentLawRow()).not.toBeInTheDocument();

    // When
    household.release();

    // Then
    expect(await findCurrentLawRow()).toHaveTextContent('No reform · 2 reports · ');
  });

  test('given a search for current law before each report is read then it does not say that nothing matches', async () => {
    // Given
    const user = userEvent.setup();
    const routes = currentLawReportRoutes();
    const household = holdFirstRequest({
      first: routes[HOUSEHOLD_REPORT_PATH],
      later: routes[HOUSEHOLD_REPORT_PATH],
    });
    stubPublicApiFetch({ ...routes, [HOUSEHOLD_REPORT_PATH]: household.handler });
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD]);
    const search = screen.getByRole('textbox', { name: 'Search reforms' });

    // When
    await user.type(search, 'current law');

    // Then
    expect(screen.queryByText(SAVED_REFORM.label!)).not.toBeInTheDocument();
    expect(screen.queryByText(NO_MATCH)).not.toBeInTheDocument();

    // When: words that Current law doesn't match, whatever the reports are
    await user.type(search, 'x');

    // Then
    expect(screen.getByText(NO_MATCH)).toBeInTheDocument();

    // When
    await user.type(search, '{Backspace}');
    household.release();

    // Then
    expect(await findCurrentLawRow()).toBeInTheDocument();
  });

  test('given another report arrives then Current law stays, with its count, until that report is read', async () => {
    // Given
    const routes = currentLawReportRoutes();
    const household = holdFirstRequest({
      first: routes[HOUSEHOLD_REPORT_PATH],
      later: routes[HOUSEHOLD_REPORT_PATH],
    });
    const fetchStub = stubPublicApiFetch({ ...routes, [HOUSEHOLD_REPORT_PATH]: household.handler });
    const queryClient = testQueryClient();
    await openLibrary([DELETED_REFORM_RECORD], [SAVED_REFORM], queryClient);
    const row = await findCurrentLawRow();
    expect(row).toHaveTextContent('No reform · 1 report · ');

    // When
    await reportsBecome(queryClient, [DELETED_REFORM_RECORD, CURRENT_LAW_HOUSEHOLD_RECORD]);
    await waitFor(() => expect(requestsTo(fetchStub, HOUSEHOLD_REPORT_PATH)).toHaveLength(1));

    // Then
    expect(row).toBeInTheDocument();
    expect(row).toHaveTextContent('No reform · 1 report · ');

    // When
    household.release();

    // Then
    await waitFor(() => expect(row).toHaveTextContent('No reform · 2 reports · '));
  });

  test('given the list is open and a society-wide report of current law alone arrives then it is never listed', async () => {
    // Given
    const user = userEvent.setup();
    const routes = currentLawReportRoutes();
    const societyWide = holdFirstRequest({
      first: routes[SOCIETY_WIDE_REPORT_PATH],
      later: routes[SOCIETY_WIDE_REPORT_PATH],
    });
    const fetchStub = stubPublicApiFetch({
      ...routes,
      [SOCIETY_WIDE_REPORT_PATH]: societyWide.handler,
    });
    const queryClient = testQueryClient();
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD], [SAVED_REFORM], queryClient);
    const list = await openCurrentLaw(user);

    // When
    await reportsBecome(queryClient, [CURRENT_LAW_RECORD, CURRENT_LAW_HOUSEHOLD_RECORD]);
    await waitFor(() => expect(requestsTo(fetchStub, SOCIETY_WIDE_REPORT_PATH)).toHaveLength(1));

    // Then
    expect(reportRows(list)).toHaveLength(1);

    // When
    societyWide.release();
    await waitForReadsLeft(queryClient, 0);

    // Then
    expect(reportRows(list)).toHaveLength(1);
    expect(within(list).getByText('2026 household report')).toBeInTheDocument();
  });

  test('given a listed report starts to show a society-wide report of current law alone then it leaves the list once that report is read', async () => {
    // Given
    const user = userEvent.setup();
    const routes = currentLawReportRoutes();
    const societyWide = holdFirstRequest({
      first: routes[SOCIETY_WIDE_REPORT_PATH],
      later: routes[SOCIETY_WIDE_REPORT_PATH],
    });
    const fetchStub = stubPublicApiFetch({
      ...routes,
      [SOCIETY_WIDE_REPORT_PATH]: societyWide.handler,
    });
    const queryClient = testQueryClient();
    await openLibrary(
      [DELETED_REFORM_RECORD, CURRENT_LAW_HOUSEHOLD_RECORD],
      [SAVED_REFORM],
      queryClient
    );
    const list = await openCurrentLaw(user);
    expect(reportRows(list)).toHaveLength(2);

    // When
    await reportsBecome(queryClient, [
      DELETED_REFORM_RECORD,
      { ...CURRENT_LAW_RECORD, id: CURRENT_LAW_HOUSEHOLD_RECORD.id },
    ]);
    await waitFor(() => expect(requestsTo(fetchStub, SOCIETY_WIDE_REPORT_PATH)).toHaveLength(1));

    // Then: until then the list shows what it last read, never the unread report
    expect(reportRows(list)).toHaveLength(2);
    expect(within(list).getByText('2026 household report')).toBeInTheDocument();

    // When
    societyWide.release();

    // Then
    await waitFor(() => expect(reportRows(list)).toHaveLength(1));
    expect(within(list).queryByText('2026 household report')).not.toBeInTheDocument();
  });

  test('given the only listed report gets another base report then Current law stays while that report is read', async () => {
    // Given
    const routes = currentLawReportRoutes();
    const household = holdFirstRequest({
      first: routes[HOUSEHOLD_REPORT_PATH],
      later: routes[HOUSEHOLD_REPORT_PATH],
    });
    const fetchStub = stubPublicApiFetch({ ...routes, [HOUSEHOLD_REPORT_PATH]: household.handler });
    const queryClient = testQueryClient();
    await openLibrary([DELETED_REFORM_RECORD], [SAVED_REFORM], queryClient);
    const row = await findCurrentLawRow();

    // When
    await reportsBecome(queryClient, [
      { ...CURRENT_LAW_HOUSEHOLD_RECORD, id: DELETED_REFORM_RECORD.id },
    ]);
    await waitFor(() => expect(requestsTo(fetchStub, HOUSEHOLD_REPORT_PATH)).toHaveLength(1));

    // Then
    expect(row).toBeInTheDocument();
    expect(row).toHaveTextContent('No reform · 1 report · Last run Dec 25, 2026');

    // When
    household.release();

    // Then
    await waitFor(() =>
      expect(row).toHaveTextContent('No reform · 1 report · Last run Dec 26, 2026')
    );
  });

  test('given a listed report has a new current run then it stays listed while that run is read', async () => {
    // Given
    const { [HOUSEHOLD_REPORT_PATH]: readHousehold, ...routes } = currentLawReportRoutes();
    const newRunId = '64646464-6464-4646-8646-646464646464';
    const newRun = holdFirstRequest({ first: readHousehold, later: readHousehold });
    const fetchStub = stubPublicApiFetch({
      ...routes,
      [HOUSEHOLD_REPORT_PATH]: (url, request) =>
        url.searchParams.get('run_id') === newRunId
          ? newRun.handler(url, request)
          : readHousehold(),
    });
    const queryClient = testQueryClient();
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD], [SAVED_REFORM], queryClient);
    const row = await findCurrentLawRow();

    // When
    await reportsBecome(queryClient, [{ ...CURRENT_LAW_HOUSEHOLD_RECORD, reportRunId: newRunId }]);
    await waitFor(() => expect(requestsTo(fetchStub, HOUSEHOLD_REPORT_PATH)).toHaveLength(2));

    // Then
    expect(row).toBeInTheDocument();
    expect(row).toHaveTextContent('No reform · 1 report · ');

    // When
    newRun.release();
    await waitForReadsLeft(queryClient, 0);

    // Then
    expect(row).toHaveTextContent('No reform · 1 report · ');
  });

  test('given two saved reports that show one run then both are counted, and the run is read once', async () => {
    // Given
    const fetchStub = stubPublicApiFetch(currentLawReportRoutes());

    // When
    await openLibrary([
      CURRENT_LAW_HOUSEHOLD_RECORD,
      { ...CURRENT_LAW_HOUSEHOLD_RECORD, id: 'second-saved-report' },
    ]);

    // Then
    expect(await findCurrentLawRow()).toHaveTextContent('No reform · 2 reports · ');
    expect(requestsTo(fetchStub, HOUSEHOLD_REPORT_PATH)).toHaveLength(1);
  });

  test('given a society-wide report of current law alone with no current run then its summary leaves it out', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...currentLawReportRoutes(),
      '/v2/reports': () =>
        jsonResponse(v2ItemsEnvelope([{ ...currentLawReport(), result: undefined }])),
    });

    // When
    await openLibrary([{ ...CURRENT_LAW_RECORD, reportRunId: null }, CURRENT_LAW_HOUSEHOLD_RECORD]);

    // Then
    expect(await findCurrentLawRow()).toHaveTextContent('No reform · 1 report · ');
    expect(requestsTo(fetchStub, '/v2/reports')).toHaveLength(1);
    expect(requestsTo(fetchStub, SOCIETY_WIDE_REPORT_PATH)).toHaveLength(0);
  });

  test('given a report that could not be read then it stays listed, and is not read over and over', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...currentLawReportRoutes(),
      [HOUSEHOLD_REPORT_PATH]: () =>
        jsonResponse({ status: 'error', message: 'Service unavailable' }, 503),
    });
    const queryClient = testQueryClient();

    // When
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD], [SAVED_REFORM], queryClient);
    const row = await findCurrentLawRow();
    await waitForReadsLeft(queryClient, 0);

    // Then: the row stayed while its badge tried the read once more
    expect(row).toBeInTheDocument();
    expect(row).toHaveTextContent('No reform · 1 report · ');
    expect(requestsTo(fetchStub, HOUSEHOLD_REPORT_PATH).length).toBeLessThanOrEqual(2);
  });

  test('given a report only API v1 holds then it stays listed', async () => {
    // When
    await openLibrary([
      { ...CURRENT_LAW_RECORD, apiReportId: '9001', reportId: null, reportRunId: null },
    ]);

    // Then
    expect(await findCurrentLawRow()).toHaveTextContent('No reform · 1 report · ');
  });

  test('given Tracked bills is open then none of these reports is read', async () => {
    // Given
    const fetchStub = stubPublicApiFetch(currentLawReportRoutes());
    const queryClient = testQueryClient();
    savedReports = [CURRENT_LAW_RECORD, CURRENT_LAW_HOUSEHOLD_RECORD];
    mockFindReforms.mockResolvedValue([SAVED_REFORM]);

    // When
    renderPage('/us/reforms', queryClient);
    await waitFor(() => expect(mockFindReforms).toHaveBeenCalled());
    await waitForReadsLeft(queryClient, 0);

    // Then
    expect(requestsTo(fetchStub, SOCIETY_WIDE_REPORT_PATH)).toHaveLength(0);
    expect(requestsTo(fetchStub, HOUSEHOLD_REPORT_PATH)).toHaveLength(0);
  });

  test('given the row is opened then it lists every such report, reading none again, and All reforms goes back', async () => {
    // Given
    const user = userEvent.setup();
    const fetchStub = stubPublicApiFetch(currentLawReportRoutes());
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD, DELETED_REFORM_RECORD]);

    // When
    const list = await openCurrentLaw(user);

    // Then
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(CURRENT_LAW_TEXT.NAME);
    expect(await within(list).findByText('2026 household report')).toBeInTheDocument();
    expect(await within(list).findByText('2027 report')).toBeInTheDocument();
    expect(within(list).getAllByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).toHaveLength(1);
    expect(requestsTo(fetchStub, HOUSEHOLD_REPORT_PATH)).toHaveLength(1);

    // When
    await user.click(screen.getByRole('button', { name: 'All reforms' }));

    // Then
    expect(await findCurrentLawRow()).toBeInTheDocument();
    expect(screen.getByText(SAVED_REFORM.label!)).toBeInTheDocument();
  });

  test('given Archive on a row, and the question answered, then the report leaves the list', async () => {
    // Given
    const user = userEvent.setup();
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD, DELETED_REFORM_RECORD]);
    const list = await openCurrentLaw(user);
    expect(reportRows(list)).toHaveLength(2);

    // When
    await user.click(within(list).getAllByRole('button', { name: 'Archive' })[0]);
    await answerArchiveQuestion(user, 'Archive');

    // Then
    await waitFor(() => expect(reportRows(list)).toHaveLength(1));
    expect(await within(list).findByText('2027 report')).toBeInTheDocument();
  });

  test('given no saved reforms then the library still says so, under Current law', async () => {
    // When
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD], []);

    // Then
    const row = await findCurrentLawRow();
    const message = screen.getByText(NO_SAVED_REFORMS);
    expect(row.compareDocumentPosition(message)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test('given a search then Current law shows while its words match, with no message that nothing does', async () => {
    // Given
    const user = userEvent.setup();
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD]);
    await findCurrentLawRow();
    const search = screen.getByRole('textbox', { name: 'Search reforms' });

    // When
    await user.type(search, 'current');

    // Then
    expect(await findCurrentLawRow()).toBeInTheDocument();
    expect(screen.queryByText(SAVED_REFORM.label!)).not.toBeInTheDocument();
    expect(screen.queryByText(NO_MATCH)).not.toBeInTheDocument();

    // When
    await user.clear(search);
    await user.type(search, 'deduction');

    // Then
    expect(screen.getByText(SAVED_REFORM.label!)).toBeInTheDocument();
    expect(queryCurrentLawRow()).not.toBeInTheDocument();
  });

  test('given no saved reforms and a search that hides Current law then it says nothing matches', async () => {
    // Given
    const user = userEvent.setup();
    await openLibrary([CURRENT_LAW_HOUSEHOLD_RECORD], []);
    await findCurrentLawRow();

    // When
    await user.type(screen.getByRole('textbox', { name: 'Search reforms' }), 'deduction');

    // Then
    expect(await screen.findByText(NO_MATCH)).toBeInTheDocument();
    expect(queryCurrentLawRow()).not.toBeInTheDocument();
    expect(screen.queryByText(NO_SAVED_REFORMS)).not.toBeInTheDocument();
  });

  test('given the saved reforms could not be read then Current law is still listed', async () => {
    // Given
    savedReports = [CURRENT_LAW_HOUSEHOLD_RECORD];
    mockFindReforms.mockRejectedValue(new Error('Service unavailable'));

    // When
    renderPage();

    // Then
    expect(await screen.findByText('Could not load your reforms')).toBeInTheDocument();
    expect(await findCurrentLawRow()).toBeInTheDocument();
  });
});
