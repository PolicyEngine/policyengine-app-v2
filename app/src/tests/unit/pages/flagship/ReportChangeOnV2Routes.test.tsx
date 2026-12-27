import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { savedReportSessionKey, sessionPageReruns } from '@/libs/flagship/reportPageSession';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  modelCatalogEnvelope,
  US_MODEL_CATALOG_TEN_YEARS,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  jsonResponse,
  requestsSent,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  reportHouseholdLinkItem,
  reportHouseholdsPath,
} from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  changeableReportRoutes,
  CHANGED_BASE_REPORT_ID,
  CHANGED_REFORM_ID,
  CHANGED_REFORM_PATH,
  CHANGED_REPORT_NAME,
  CHANGED_ROW_ID,
  CHANGED_ROW_PATH,
  CHANGED_RUN_ID,
  CHANGED_VALUE,
  EARLIER_RUN_FAILURE,
  SAVED_REPORTS_PATH,
  type SentWrites,
} from '@/tests/fixtures/pages/flagship/reportChangeMocks';
import { reportPath } from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/** App v3 on API v2's routes: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: () => undefined,
}));

/** No validation pin is saved: the only writes these tests look for are the change's. */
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

const UPDATE_REPORT = 'Update existing report';
const CREATE_REPORT = 'Create new report';
const CHANGED_SINCE_LINK =
  'This report has changed since this link was made. These are its current results.';

/** How long the page may take to load its report, its policy and their parameters. */
const PAGE_TIMEOUT = { timeout: 5000 };

const noWrites = (): SentWrites => ({ submissions: [], rowPatches: [], reformPatches: [] });

/** Opens a report link; the signed-out browser user has an account store, `auth` null has none. */
function renderPage(
  link: string,
  { search = '', auth = makeAuthValue() }: { search?: string; auth?: AuthContextValue | null } = {}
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
  return navigation;
}

type User = ReturnType<typeof userEvent.setup>;

/**
 * Opens Modify reform with its rows loaded: `shows` is the row's remove
 * button. Rows that load after the panel was opened start it over, closed.
 */
async function openPanel(user: User, shows: RegExp = /^remove maximum credit per child/i) {
  await waitFor(async () => {
    const opener = screen.queryByRole('button', { name: /open modify reform/i });
    if (opener) {
      await user.click(opener);
    }
    expect(screen.getByRole('button', { name: shows })).toBeInTheDocument();
  }, PAGE_TIMEOUT);
}

async function typeCreditValue(user: User) {
  const creditValue = screen.getByLabelText(/^new value for maximum credit per child/i);
  await user.clear(creditValue);
  await user.type(creditValue, String(CHANGED_VALUE));
}

/** The requests that wrote something. */
const writesSent = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
  requestsSent(fetchStub).filter((request) => !request.startsWith('GET '));

describe('FlagshipReportPage on the v2 routes, a change of the report', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    localStorage.clear();
    clearDraftReform();
    forgetComparisonReports();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given the owner changes a value then the same association names the new report, and no association is made', async () => {
    // Given
    const writes = noWrites();
    const fetchStub = stubPublicApiFetch(changeableReportRoutes({ writes }));
    const user = userEvent.setup();
    const navigation = renderPage(CHANGED_ROW_ID);
    await openPanel(user);
    await typeCreditValue(user);

    // When
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));

    // Then
    await waitFor(() => expect(writes.reformPatches).toHaveLength(1));
    expect(writes.rowPatches).toEqual([
      expect.objectContaining({
        report_id: CHANGED_BASE_REPORT_ID,
        current_run_id: CHANGED_RUN_ID,
        user_policy_id: CHANGED_REFORM_ID,
      }),
    ]);
    expect(writes.rowPatches[0]).not.toHaveProperty('name');
    // The report first, then the reform it was run from, whose name stays.
    const sent = writesSent(fetchStub);
    expect(sent).not.toContain(`POST ${SAVED_REPORTS_PATH}`);
    expect(sent).not.toContain('POST /v2/user-policies');
    expect(sent.indexOf(`PATCH ${CHANGED_ROW_PATH}`)).toBeLessThan(
      sent.indexOf(`PATCH ${CHANGED_REFORM_PATH}`)
    );
    expect(writes.reformPatches[0]).not.toHaveProperty('name');
    // The page, at the same address, reads the new report.
    await waitFor(() =>
      expect(requestsTo(fetchStub, reportPath(CHANGED_BASE_REPORT_ID)).length).toBeGreaterThan(0)
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: CHANGED_REPORT_NAME })
    ).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  test('given the owner changes the population then the same association names the new report, and no association or reform is made', async () => {
    // Given
    const writes = noWrites();
    const fetchStub = stubPublicApiFetch(changeableReportRoutes({ writes }));
    const user = userEvent.setup();
    const navigation = renderPage(CHANGED_ROW_ID);
    await openPanel(user);
    await user.click(screen.getByRole('button', { name: 'Population: California' }));
    await user.click(await screen.findByRole('option', { name: /nationwide/i }));

    // When
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));

    // Then
    await waitFor(() => expect(writes.rowPatches).toHaveLength(1));
    expect(writes.submissions).toEqual([expect.objectContaining({ region_code: 'us' })]);
    expect(writes.rowPatches[0]).toMatchObject({ report_id: CHANGED_BASE_REPORT_ID });
    expect(writes.rowPatches[0]).not.toHaveProperty('user_policy_id');
    const sent = writesSent(fetchStub);
    expect(sent).not.toContain(`POST ${SAVED_REPORTS_PATH}`);
    expect(sent.filter((request) => request.includes('/v2/user-policies'))).toEqual([]);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  test('given the owner changes the years then the same association names the new report, and no association is made', async () => {
    // Given
    const writes = noWrites();
    const fetchStub = stubPublicApiFetch({
      ...changeableReportRoutes({ writes }),
      '/v2/model-catalog': () => jsonResponse(modelCatalogEnvelope(US_MODEL_CATALOG_TEN_YEARS)),
    });
    await seedV2ModelCatalog();
    const user = userEvent.setup();
    const navigation = renderPage(CHANGED_ROW_ID);
    await openPanel(user);
    await user.click(screen.getByRole('button', { name: 'Year: 2026' }));
    await user.click(await screen.findByRole('tab', { name: '3 years' }));
    await user.keyboard('{Escape}');

    // When
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));

    // Then
    await waitFor(() => expect(writes.rowPatches).toHaveLength(1));
    expect(writes.submissions).toEqual([
      expect.objectContaining({ kind: 'budget_window', budget_window_size: 3 }),
    ]);
    expect(writes.rowPatches[0]).toMatchObject({
      report_id: CHANGED_BASE_REPORT_ID,
      current_run_id: CHANGED_RUN_ID,
      budget_window_years: 3,
    });
    expect(writesSent(fetchStub)).not.toContain(`POST ${SAVED_REPORTS_PATH}`);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  test('given the owner changes the dynamics then the same association names the new report, and no association is made', async () => {
    // Given
    const writes = noWrites();
    const fetchStub = stubPublicApiFetch(changeableReportRoutes({ writes, withDynamic: true }));
    const user = userEvent.setup();
    const navigation = renderPage(CHANGED_ROW_ID);
    await openPanel(user, /^remove income elasticity/i);
    await user.click(screen.getByRole('button', { name: /^remove income elasticity/i }));

    // When
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));

    // Then
    await waitFor(() => expect(writes.rowPatches).toHaveLength(1));
    expect(writes.rowPatches[0]).toMatchObject({ report_id: CHANGED_BASE_REPORT_ID });
    const sent = writesSent(fetchStub);
    expect(sent).not.toContain(`POST ${SAVED_REPORTS_PATH}`);
    expect(sent.filter((request) => request.includes('/v2/user-policies'))).toEqual([]);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  test('given a re-run of the earlier report fails after the change then the changed report does not show it', async () => {
    // Given: a re-run API v2 hasn't answered as the report changes
    const writes = noWrites();
    const fetchStub = stubPublicApiFetch(changeableReportRoutes({ writes }));
    const earlierReport = savedReportSessionKey({
      id: CHANGED_ROW_ID,
      reportId: V2_ECONOMY_REPORT_ID,
    });
    const request = sessionPageReruns.startRequest(earlierReport);
    const user = userEvent.setup();
    renderPage(CHANGED_ROW_ID);
    await openPanel(user);
    await typeCreditValue(user);
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));
    await waitFor(() => expect(writes.reformPatches).toHaveLength(1));
    await waitFor(() =>
      expect(requestsTo(fetchStub, reportPath(CHANGED_BASE_REPORT_ID)).length).toBeGreaterThan(0)
    );

    // When
    act(() =>
      sessionPageReruns.setFromRequest(earlierReport, request, {
        kind: 'failed',
        message: 'The worker was lost.',
        force: false,
      })
    );

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.queryByText(/the re-run failed/i)).not.toBeInTheDocument();
  });

  test('given the new run starts then the same link shows its progress', async () => {
    // Given
    stubPublicApiFetch(changeableReportRoutes({ calculating: true }));
    const user = userEvent.setup();
    const navigation = renderPage(CHANGED_ROW_ID);
    await openPanel(user);
    await typeCreditValue(user);

    // When
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));

    // Then
    expect(await screen.findByText(/^Calculating the results for California/)).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  test('given the submission fails then the earlier results and the typed values stay', async () => {
    // Given
    const writes = noWrites();
    const fetchStub = stubPublicApiFetch(changeableReportRoutes({ writes, failSubmission: true }));
    const user = userEvent.setup();
    renderPage(CHANGED_ROW_ID);
    await openPanel(user);
    await typeCreditValue(user);

    // When
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));

    // Then
    expect(await screen.findByText('Could not update the report. Try again.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^new value for maximum credit per child/i)).toHaveValue(
      CHANGED_VALUE
    );
    expect(screen.getByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: UPDATE_REPORT })).toBeEnabled();
    expect(writes.rowPatches).toEqual([]);
    expect(writes.reformPatches).toEqual([]);
    expect(requestsTo(fetchStub, reportPath(CHANGED_BASE_REPORT_ID))).toEqual([]);
  });

  test('given a link to a run of the report before the change then the current results show, with a notice', async () => {
    // Given: the association names another base report since the link was made
    const fetchStub = stubPublicApiFetch(changeableReportRoutes({ alreadyChanged: true }));

    // When
    renderPage(CHANGED_ROW_ID, { search: `?run=${V2_REPORT_RUN_ID}` });

    // Then
    expect(await screen.findByText(CHANGED_SINCE_LINK)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: CHANGED_REPORT_NAME })
    ).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.queryByText('This report could not be found')).not.toBeInTheDocument();
    expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID))).toEqual([]);
  });

  test('given that link and the window gets the focus again then the results and what was typed stay', async () => {
    // Given
    const fetchStub = stubPublicApiFetch(changeableReportRoutes({ alreadyChanged: true }));
    const user = userEvent.setup();
    renderPage(CHANGED_ROW_ID, { search: `?run=${V2_REPORT_RUN_ID}` });
    await openPanel(user);
    await typeCreditValue(user);
    const missingRunReads = () =>
      requestsTo(fetchStub, reportPath(CHANGED_BASE_REPORT_ID)).filter(
        (url) => url.searchParams.get('run_id') === V2_REPORT_RUN_ID
      ).length;
    const readsBefore = missingRunReads();

    // When
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    focusManager.setFocused(undefined);

    // Then: the run that isn't there isn't asked for again
    expect(screen.getByText(CHANGED_SINCE_LINK)).toBeInTheDocument();
    expect(screen.getByLabelText(/^new value for maximum credit per child/i)).toHaveValue(
      CHANGED_VALUE
    );
    expect(missingRunReads()).toBe(readsBefore);
  });

  test("given a link to the report's current run then no notice shows", async () => {
    // Given
    stubPublicApiFetch(changeableReportRoutes({ alreadyChanged: true }));

    // When
    renderPage(CHANGED_ROW_ID, { search: `?run=${CHANGED_RUN_ID}` });

    // Then
    expect(await screen.findByRole('tab', { name: 'Validation' })).toBeInTheDocument();
    expect(screen.queryByText(CHANGED_SINCE_LINK)).not.toBeInTheDocument();
  });

  test('given a browser-only record then it moves to the new report, and its link names the new report and run', async () => {
    // Given: sign-in off, and this browser's record of the report's run
    const fetchStub = stubPublicApiFetch(changeableReportRoutes());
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
    const navigation = renderPage(V2_ECONOMY_REPORT_ID, {
      search: `?run=${V2_REPORT_RUN_ID}`,
      auth: null,
    });
    await openPanel(user);
    await typeCreditValue(user);

    // When
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));

    // Then
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith(
        `/us/report/${CHANGED_BASE_REPORT_ID}?run=${CHANGED_RUN_ID}`
      )
    );
    const [moved, ...others] = await browserStore.findMine('us');
    expect(others).toEqual([]);
    expect(moved).toMatchObject({
      id: record.id,
      title: 'Browser report',
      reportId: CHANGED_BASE_REPORT_ID,
      reportRunId: CHANGED_RUN_ID,
    });
    expect(writesSent(fetchStub).filter((request) => request.includes('/v2/user-'))).toEqual([]);
  });

  test('given the report has a linked household then its list is read again', async () => {
    // Given: the Household tab is open, which waits for the model's variables
    const fetchStub = stubPublicApiFetch({
      ...changeableReportRoutes({ households: [reportHouseholdLinkItem(CHANGED_ROW_ID)] }),
      [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
    });
    const user = userEvent.setup();
    const listReads = () => requestsTo(fetchStub, reportHouseholdsPath(CHANGED_ROW_ID)).length;
    renderPage(CHANGED_ROW_ID, { search: '?tab=household' });
    await waitFor(() => expect(listReads()).toBeGreaterThan(0), PAGE_TIMEOUT);
    await openPanel(user);
    await typeCreditValue(user);
    const readsBeforeTheChange = listReads();

    // When
    await user.click(screen.getByRole('button', { name: UPDATE_REPORT }));

    // Then: none of the earlier report's households shows from the cache
    await waitFor(() => expect(listReads()).toBeGreaterThan(readsBeforeTheChange), PAGE_TIMEOUT);
    expect(requestsTo(fetchStub, reportPath(CHANGED_BASE_REPORT_ID)).length).toBeGreaterThan(0);
  });

  test("given a reader who doesn't own the report then the panel offers only a new report", async () => {
    // Given
    stubPublicApiFetch(changeableReportRoutes({ owner: false }));
    const user = userEvent.setup();
    renderPage(CHANGED_ROW_ID);
    await openPanel(user);

    // When
    await typeCreditValue(user);

    // Then
    expect(screen.getByRole('button', { name: CREATE_REPORT })).toBeEnabled();
    expect(screen.queryByRole('button', { name: UPDATE_REPORT })).not.toBeInTheDocument();
  });

  test('given Edit in Build on the report then the draft keeps which report and reform it came from', async () => {
    // Given
    stubPublicApiFetch(changeableReportRoutes());
    const user = userEvent.setup();
    const navigation = renderPage(CHANGED_ROW_ID);
    await openPanel(user);
    await typeCreditValue(user);

    // When
    await user.click(screen.getByRole('button', { name: /edit in build/i }));

    // Then
    expect(navigation.push).toHaveBeenCalledWith('/us/build');
    expect(getDraftReform()).toMatchObject({
      editingReformId: CHANGED_REFORM_ID,
      report: {
        id: CHANGED_ROW_ID,
        link: CHANGED_ROW_ID,
        name: CHANGED_REPORT_NAME,
        reformId: CHANGED_REFORM_ID,
      },
    });
  });

  test('given the report whose run failed then its Edit in Build keeps which report and reform it came from', async () => {
    // Given
    stubPublicApiFetch(changeableReportRoutes({ failed: true }));
    const user = userEvent.setup();
    renderPage(CHANGED_ROW_ID);
    await screen.findByText(new RegExp(EARLIER_RUN_FAILURE), undefined, PAGE_TIMEOUT);

    // When
    await user.click(await screen.findByRole('button', { name: 'Edit in Build' }));

    // Then
    await waitFor(() =>
      expect(getDraftReform()).toMatchObject({
        editingReformId: CHANGED_REFORM_ID,
        report: { id: CHANGED_ROW_ID, link: CHANGED_ROW_ID, name: CHANGED_REPORT_NAME },
      })
    );
  });

  test('given a report of three years whose run failed then its Edit in Build keeps the three years', async () => {
    // Given
    stubPublicApiFetch(changeableReportRoutes({ failed: true, windowYears: 3 }));
    const user = userEvent.setup();
    renderPage(CHANGED_ROW_ID);
    await screen.findByText(new RegExp(EARLIER_RUN_FAILURE), undefined, PAGE_TIMEOUT);

    // When
    await user.click(await screen.findByRole('button', { name: 'Edit in Build' }));

    // Then
    await waitFor(() => expect(getDraftReform()).toMatchObject({ year: 2026, windowYears: 3 }));
  });

  test("given a reader who doesn't own the failed report then its draft names no report to change", async () => {
    // Given
    stubPublicApiFetch(changeableReportRoutes({ failed: true, owner: false }));
    const user = userEvent.setup();
    renderPage(CHANGED_ROW_ID);
    await screen.findByText(new RegExp(EARLIER_RUN_FAILURE), undefined, PAGE_TIMEOUT);

    // When
    await user.click(await screen.findByRole('button', { name: 'Edit in Build' }));

    // Then
    await waitFor(() => expect(getDraftReform()?.provisions.length).toBeGreaterThan(0));
    expect(getDraftReform()?.report).toBeUndefined();
    expect(getDraftReform()?.editingReformId).toBeUndefined();
  });
});
