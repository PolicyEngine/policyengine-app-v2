import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import { NavigationProvider } from '@/contexts/NavigationContext';
import {
  addDraftProvision,
  clearDraftReform,
  loadProvisionsIntoDraft,
  setDraftHousehold,
  setDraftPopulation,
  setDraftYear,
  startDraftReform,
  updateDraftProvisionValue,
  useDraftReform,
} from '@/libs/draftReform';
import {
  forgetAccountReportMeta,
  readReportMeta,
  type RunReportBaseline,
} from '@/libs/flagship/runReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  requestsSent,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { SAVED_HOUSEHOLD_YEAR, V2_HOUSEHOLD_IDS } from '@/tests/fixtures/api/savedHouseholdMocks';
import { errorResponse } from '@/tests/fixtures/api/v2UserMocks';
import {
  ARCHIVED_COMPARISON,
  buildHouseholdReportRoutes,
  NEW_ROW_ID,
  noHouseholdWrites,
  OWN_REPORT_CHANGE,
  OWN_SOCIETY_WIDE_REPORT,
} from '@/tests/fixtures/components/flagship/buildHouseholdReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import { PICKED_FAMILY } from '@/tests/fixtures/libs/draftReformHouseholdMocks';
import {
  CHANGED_BASE_REPORT_ID,
  CHANGED_REFORM_ID,
  CHANGED_ROW_ID,
  CHANGED_ROW_PATH,
  CHANGED_RUN_ID,
  CHANGED_VALUE,
  SAVED_REPORTS_PATH,
} from '@/tests/fixtures/pages/flagship/reportChangeMocks';

/** App v3 on API v2's routes: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: 'ready', message: null, retry: vi.fn() }),
}));

const UPDATE_REPORT = { name: 'Update existing report' };
const CREATE_REPORT = { name: 'Create new report' };

const mockSavingChange = vi.fn();

function RunBarHarness() {
  const draft = useDraftReform();
  return draft ? <DraftRunBar draft={draft} onSavingChange={mockSavingChange} /> : null;
}

/** Build's run bar as this browser's signed-out user, who has an account store. */
function renderRunBar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const { unmount } = render(
    <AuthTestProvider value={makeAuthValue()}>
      <QueryClientProvider client={queryClient}>
        <NavigationProvider value={navigation}>
          <RunBarHarness />
        </NavigationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
  return { ...navigation, unmount };
}

/** The report's Edit in Build, then the saved family chosen as the population. */
function openOwnReportInBuild(comparison?: RunReportBaseline) {
  loadProvisionsIntoDraft('us', [OWN_REPORT_CHANGE], {
    label: OWN_SOCIETY_WIDE_REPORT.name,
    year: Number(SAVED_HOUSEHOLD_YEAR),
    region: OWN_SOCIETY_WIDE_REPORT.region,
    reformId: OWN_SOCIETY_WIDE_REPORT.reformId,
    comparison,
    report: OWN_SOCIETY_WIDE_REPORT,
  });
  setDraftHousehold('us', PICKED_FAMILY);
}

/** The same change and household in a draft opened from no report. */
function startNewHouseholdDraft() {
  clearDraftReform();
  startDraftReform('us', 'manual');
  addDraftProvision('us', OWN_REPORT_CHANGE);
  setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
  setDraftHousehold('us', PICKED_FAMILY);
}

/** The requests that change or make a user-report association. */
const associationWrites = (fetchStub: ReturnType<typeof stubPublicApiFetch>) =>
  requestsSent(fetchStub).filter(
    (request) => !request.startsWith('GET ') && request.includes(SAVED_REPORTS_PATH)
  );

describe("Build running a household report from a report of the person's own", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    forgetAccountReportMeta();
    stubPublicApiFetch(buildHouseholdReportRoutes(noHouseholdWrites()));
    await seedV2ModelCatalog();
    openOwnReportInBuild();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given Update existing report then the same association names the household report, none is made, and its link opens', async () => {
    // Given
    const writes = noHouseholdWrites();
    const fetchStub = stubPublicApiFetch(buildHouseholdReportRoutes(writes));
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', UPDATE_REPORT)).toBeEnabled());

    // When
    await user.click(screen.getByRole('button', UPDATE_REPORT));

    // Then
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledExactlyOnceWith(`/us/report/${CHANGED_ROW_ID}`)
    );
    expect(associationWrites(fetchStub)).toEqual([`PATCH ${CHANGED_ROW_PATH}`]);
    expect(writes.submissions).toEqual([
      expect.objectContaining({ kind: 'household', household_id: V2_HOUSEHOLD_IDS.FAMILY }),
    ]);
    expect(writes.rowPatches[0]).toMatchObject({
      report_id: CHANGED_BASE_REPORT_ID,
      current_run_id: CHANGED_RUN_ID,
      budget_window_years: null,
    });
    // Asked for as this browser's user, whose newest request dates the report.
    expect(writes.submittedAs).toEqual([expect.any(String)]);
    // The reform's values didn't change: the report keeps it.
    expect(writes.rowPatches[0]).not.toHaveProperty('user_policy_id');
    expect(writes.reformPatches).toEqual([]);
  });

  test('given a changed value and Update existing report then the reform takes it after the association moved', async () => {
    // Given
    updateDraftProvisionValue(OWN_REPORT_CHANGE.path, CHANGED_VALUE);
    const writes = noHouseholdWrites();
    const fetchStub = stubPublicApiFetch(buildHouseholdReportRoutes(writes));
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', UPDATE_REPORT)).toBeEnabled());

    // When
    await user.click(screen.getByRole('button', UPDATE_REPORT));

    // Then
    await waitFor(() => expect(navigation.push).toHaveBeenCalledTimes(1));
    expect(associationWrites(fetchStub)).toEqual([`PATCH ${CHANGED_ROW_PATH}`]);
    expect(writes.rowPatches[0]).toMatchObject({ user_policy_id: CHANGED_REFORM_ID });
    expect(writes.reformPatches).toHaveLength(1);
    const sent = requestsSent(fetchStub);
    expect(sent.indexOf(`PATCH ${CHANGED_ROW_PATH}`)).toBeLessThan(
      sent.indexOf(`PATCH /v2/user-policies/${CHANGED_REFORM_ID}`)
    );
  });

  test("given the report's society-wide run in this tab then nothing kept of that run stays once the report is a household's", async () => {
    // Given: the report calculated again for California
    stubPublicApiFetch(buildHouseholdReportRoutes(noHouseholdWrites()));
    setDraftPopulation({ scope: 'national', region: OWN_SOCIETY_WIDE_REPORT.region });
    const user = userEvent.setup();
    const societyWide = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', UPDATE_REPORT)).toBeEnabled());
    await user.click(screen.getByRole('button', UPDATE_REPORT));
    await waitFor(() => expect(societyWide.push).toHaveBeenCalledTimes(1));
    societyWide.unmount();
    expect(readReportMeta(CHANGED_ROW_ID)).toMatchObject({ title: OWN_SOCIETY_WIDE_REPORT.name });

    // When
    setDraftHousehold('us', PICKED_FAMILY);
    const household = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', UPDATE_REPORT)).toBeEnabled());
    await user.click(screen.getByRole('button', UPDATE_REPORT));

    // Then
    await waitFor(() => expect(household.push).toHaveBeenCalledTimes(1));
    expect(readReportMeta(CHANGED_ROW_ID)).toBeNull();
  });

  test('given the reform could not be written after the association moved then pressing again finishes the change', async () => {
    // Given
    updateDraftProvisionValue(OWN_REPORT_CHANGE.path, CHANGED_VALUE);
    const writes = noHouseholdWrites();
    const fetchStub = stubPublicApiFetch(
      buildHouseholdReportRoutes(writes, { failFirstReformWrite: true })
    );
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', UPDATE_REPORT)).toBeEnabled());
    await user.click(screen.getByRole('button', UPDATE_REPORT));
    await screen.findByText('Could not update the report. Try again.');
    expect(navigation.push).not.toHaveBeenCalled();

    // When
    await user.click(screen.getByRole('button', UPDATE_REPORT));

    // Then
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledExactlyOnceWith(`/us/report/${CHANGED_ROW_ID}`)
    );
    expect(associationWrites(fetchStub)).toEqual([
      `PATCH ${CHANGED_ROW_PATH}`,
      `PATCH ${CHANGED_ROW_PATH}`,
    ]);
    expect(writes.reformPatches).toHaveLength(1);
  });

  test('given Create new report then one new association names the household report, and the first stays as it was', async () => {
    // Given
    const writes = noHouseholdWrites();
    const fetchStub = stubPublicApiFetch(buildHouseholdReportRoutes(writes));
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', CREATE_REPORT)).toBeEnabled());

    // When
    await user.click(screen.getByRole('button', CREATE_REPORT));

    // Then
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledExactlyOnceWith(`/us/report/${NEW_ROW_ID}`)
    );
    expect(associationWrites(fetchStub)).toEqual([`POST ${SAVED_REPORTS_PATH}`]);
    expect(writes.rowPosts[0]).toMatchObject({
      report_id: CHANGED_BASE_REPORT_ID,
      current_run_id: CHANGED_RUN_ID,
    });
    expect(writes.reformPatches).toEqual([]);
  });

  test('given a report compared with a reform archived since then Create new report compares the household with it, and the new association names it', async () => {
    // Given
    openOwnReportInBuild(ARCHIVED_COMPARISON);
    const writes = noHouseholdWrites();
    stubPublicApiFetch(buildHouseholdReportRoutes(writes));
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', CREATE_REPORT)).toBeEnabled());

    // When
    await user.click(screen.getByRole('button', CREATE_REPORT));

    // Then
    await waitFor(() => expect(navigation.push).toHaveBeenCalledTimes(1));
    expect(writes.submissions).toEqual([
      expect.objectContaining({
        kind: 'household',
        baseline: { policy_id: ARCHIVED_COMPARISON.v2PolicyId },
      }),
    ]);
    expect(writes.rowPosts).toEqual([
      expect.objectContaining({ baseline_user_policy_id: ARCHIVED_COMPARISON.reformId }),
    ]);
  });

  test('given a report compared with a reform archived since then Update existing report compares the household with it, and the association keeps its comparison', async () => {
    // Given
    openOwnReportInBuild(ARCHIVED_COMPARISON);
    const writes = noHouseholdWrites();
    stubPublicApiFetch(buildHouseholdReportRoutes(writes));
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', UPDATE_REPORT)).toBeEnabled());

    // When
    await user.click(screen.getByRole('button', UPDATE_REPORT));

    // Then
    await waitFor(() => expect(navigation.push).toHaveBeenCalledTimes(1));
    expect(writes.submissions).toEqual([
      expect.objectContaining({
        kind: 'household',
        baseline: { policy_id: ARCHIVED_COMPARISON.v2PolicyId },
      }),
    ]);
    expect(writes.rowPatches).toHaveLength(1);
    expect(writes.rowPatches[0]).not.toHaveProperty('baseline_user_policy_id');
  });

  test('given a new draft and Create new report then the page is told to stay locked until the household report opens', async () => {
    // Given: a draft from no report, whose household report API v2 is slow to take
    startNewHouseholdDraft();
    const routes = buildHouseholdReportRoutes(noHouseholdWrites());
    let answerSubmission: () => void = () => {};
    const submission = new Promise<void>((resolve) => {
      answerSubmission = resolve;
    });
    const fetchStub = stubPublicApiFetch({
      ...routes,
      '/v2/reports': async (url, request) => {
        await submission;
        return routes['/v2/reports'](url, request);
      },
    });
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', CREATE_REPORT)).toBeEnabled());
    expect(mockSavingChange).toHaveBeenLastCalledWith(false);

    // When: the reform is saved, and the report is submitted
    await user.click(screen.getByRole('button', CREATE_REPORT));
    await waitFor(() => expect(requestsSent(fetchStub)).toContain('POST /v2/reports'));

    // Then
    expect(mockSavingChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('button', { name: 'Creating new report…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled();

    // When
    await act(async () => answerSubmission());

    // Then
    await waitFor(() => expect(navigation.push).toHaveBeenCalledTimes(1));
    expect(mockSavingChange).toHaveBeenLastCalledWith(true);
  });

  test('given a new draft whose household report cannot start then the page is told to unlock, and the bar says so', async () => {
    // Given
    startNewHouseholdDraft();
    stubPublicApiFetch({
      ...buildHouseholdReportRoutes(noHouseholdWrites()),
      '/v2/reports': () => errorResponse(503, 'The simulation service is unavailable.'),
    });
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', CREATE_REPORT)).toBeEnabled());

    // When
    await user.click(screen.getByRole('button', CREATE_REPORT));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not start the report. Try again.'
    );
    expect(mockSavingChange).toHaveBeenCalledWith(true);
    expect(mockSavingChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('button', CREATE_REPORT)).toBeEnabled();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  test('given the report has households then the bar says to create a new report, and nothing opens', async () => {
    // Given
    const writes = noHouseholdWrites();
    stubPublicApiFetch(buildHouseholdReportRoutes(writes, { hasHouseholds: true }));
    const user = userEvent.setup();
    const navigation = renderRunBar();
    await waitFor(() => expect(screen.getByRole('button', UPDATE_REPORT)).toBeEnabled());

    // When
    await user.click(screen.getByRole('button', UPDATE_REPORT));

    // Then
    expect(
      await screen.findByText(
        "This report has households, so it can't become a household report. Create a new report instead."
      )
    ).toBeInTheDocument();
    expect(writes.rowPosts).toEqual([]);
    expect(navigation.push).not.toHaveBeenCalled();
    expect(screen.getByRole('button', CREATE_REPORT)).toBeEnabled();
  });
});
