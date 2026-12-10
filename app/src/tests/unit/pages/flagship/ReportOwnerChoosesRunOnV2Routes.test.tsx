import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  EARLIER_RUN_ID,
  earlierReport,
  holdAnswer,
  NEW_LINE,
  NEW_RUN_ID,
  OLD_LINE,
  OUT_OF_DATE,
  outOfDateReport,
  pendingNewReport,
  policyRoutes,
  reportRoutes,
  RERUN_BUTTON,
  rerunRequests,
  ROW_ID,
  runsPath,
  savedReportPath,
  savedReportUpdates,
  succeededNewReport,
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

/** What the page asks once a re-run of a report whose owner chooses its run has succeeded. */
const NEW_RUN_QUESTION = 'Show the new results on the link?';
/** The button that makes the run the page shows the one the report's link shows. */
const SHOW_ON_LINK = 'Show this run on the link';
/** The link back to the run the report's link shows. */
const CURRENT_RESULTS_LINK = 'View the current results';
/** The report's link, without `?run=`: it shows the saved report's current run. */
const LINK_PATH = `/us/report/${ROW_ID}`;
/** The report's link at the new run. */
const NEW_RUN_PATH = `${LINK_PATH}?run=${NEW_RUN_ID}`;
/** A re-run the owner asks for, as API v2 receives it. */
const OWNERS_RERUN = {
  path: runsPath(V2_ECONOMY_REPORT_ID),
  body: { force: false, include_cliffs: false },
};
/** The progress card's title while the owner's re-run calculates, on whichever versions it names. */
const RECALCULATING = /^Recalculating on/;
/** How long a followed run's reads take to see a change: they repeat every 3 seconds. */
const FOLLOW_TIMEOUT = { timeout: 6000 };

function renderPage({
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  search = '',
}: { queryClient?: QueryClient; search?: string } = {}) {
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const pageAt = (pageSearch: string) => (
    <AuthTestProvider value={makeAuthValue()}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: LINK_PATH, search: pageSearch }}>
          <NavigationProvider value={navigation}>
            <FlagshipReportPage userReportId={ROW_ID} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
  const { rerender } = render(pageAt(search));
  /** The same page, still open, at another query string, as after it moves its link. */
  const openAt = (nextSearch: string) => rerender(pageAt(nextSearch));
  return { navigation, openAt };
}

/**
 * Waits until the page has read everything that decides whether it re-runs
 * by itself (the report's policy and the owner's saved report), and a
 * little longer, so a re-run it would send has been sent.
 */
async function waitForTheDecision(fetchStub: ReturnType<typeof stubPublicApiFetch>) {
  await waitFor(() =>
    expect(requestsTo(fetchStub, `/v2/policies/${V2_REFORM_POLICY_ID}`).length).toBeGreaterThan(0)
  );
  await waitFor(() =>
    expect(requestsTo(fetchStub, savedReportPath(ROW_ID)).length).toBeGreaterThan(0)
  );
  await new Promise((resolve) => setTimeout(resolve, 150));
}

/**
 * The owner's saved report whose owner chooses its current run, out of
 * date at its current run, and its re-run, which calculates until the
 * test lets it succeed. With `failFirstUpdate`, the first save of a run
 * as the current run is refused.
 */
function ownerChoosesRunRoutes({
  rerun = pendingNewReport,
  failFirstUpdate = false,
}: { rerun?: () => unknown; failFirstUpdate?: boolean } = {}) {
  let newRunRead = pendingNewReport;
  const fetchStub = stubPublicApiFetch({
    ...policyRoutes(),
    ...reportRoutes({
      currentRead: outOfDateReport,
      readByRun: { [NEW_RUN_ID]: () => newRunRead(), [EARLIER_RUN_ID]: earlierReport },
      rerun,
      ownerChoosesRun: true,
      failFirstUpdate,
    }),
  });
  return {
    fetchStub,
    succeed: () => {
      newRunRead = succeededNewReport;
    },
  };
}

/** The owner clicks the out-of-date notice's re-run button. */
async function clickRerun() {
  const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
  await userEvent.click(await within(notice).findByRole('button', { name: RERUN_BUTTON }));
}

describe('FlagshipReportPage on the API v2 routes, for a saved report whose owner chooses its current run', () => {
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

  test('given its current run is out of date then the page runs nothing by itself and offers the re-run', async () => {
    // Given
    const { fetchStub } = ownerChoosesRunRoutes();

    // When
    renderPage();
    await waitForTheDecision(fetchStub);

    // Then
    expect(await rerunRequests(fetchStub)).toEqual([]);
    const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
    expect(within(notice).getByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
  });

  test('given a standard saved report out of date then the page still re-runs it by itself', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...policyRoutes(),
      ...reportRoutes({
        currentRead: outOfDateReport,
        rerun: pendingNewReport,
        ownerChoosesRun: false,
      }),
    });

    // When
    renderPage();

    // Then: sent once the page has read the report's policy and the owner's saved report
    await waitFor(
      async () => expect(await rerunRequests(fetchStub)).toEqual([OWNERS_RERUN]),
      FOLLOW_TIMEOUT
    );
  });

  test('given the owner re-runs it then the new run opens at its own link, nothing is saved, and the page asks whether to show it on the link', async () => {
    // Given
    const { fetchStub, succeed } = ownerChoosesRunRoutes();
    const page = renderPage();
    await clickRerun();
    await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([OWNERS_RERUN]));

    // When
    succeed();

    // Then
    expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
    await waitFor(() => expect(page.navigation.replace).toHaveBeenCalledWith(NEW_RUN_PATH));
    expect(await screen.findByText(NEW_RUN_QUESTION)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeInTheDocument();
    // Before the address has moved to the new run, the notice above the
    // question already links back to the current results
    const currentResultsLink = screen.getByRole('link', { name: CURRENT_RESULTS_LINK });
    expect(currentResultsLink).toHaveAttribute('href', LINK_PATH);
    expect(
      currentResultsLink.compareDocumentPosition(screen.getByText(NEW_RUN_QUESTION)) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);
  });

  test('given the page asks about the new run then Yes saves it as the current run and moves to the link', async () => {
    // Given
    const { fetchStub, succeed } = ownerChoosesRunRoutes();
    const page = renderPage();
    await clickRerun();
    await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([OWNERS_RERUN]));
    succeed();
    await waitFor(() => expect(page.navigation.replace).toHaveBeenCalledWith(NEW_RUN_PATH), {
      timeout: FOLLOW_TIMEOUT.timeout,
    });
    page.openAt(`?run=${NEW_RUN_ID}`);

    // When
    await userEvent.click(await screen.findByRole('button', { name: 'Yes' }));

    // Then
    await waitFor(async () =>
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
        { current_run_id: NEW_RUN_ID, validation: null },
      ])
    );
    await waitFor(() => expect(page.navigation.replace).toHaveBeenLastCalledWith(LINK_PATH));
  });

  test('given the page asks about the new run then Not now saves nothing and leaves a button that shows this run on the link', async () => {
    // Given
    const { fetchStub, succeed } = ownerChoosesRunRoutes();
    const page = renderPage();
    await clickRerun();
    await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([OWNERS_RERUN]));
    succeed();
    await waitFor(() => expect(page.navigation.replace).toHaveBeenCalledWith(NEW_RUN_PATH), {
      timeout: FOLLOW_TIMEOUT.timeout,
    });
    page.openAt(`?run=${NEW_RUN_ID}`);

    // When
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    // Then
    expect(screen.queryByText(NEW_RUN_QUESTION)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: CURRENT_RESULTS_LINK })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: SHOW_ON_LINK })).toBeInTheDocument();
    expect(screen.getByText(NEW_LINE)).toBeInTheDocument();
    expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);
  });

  test('given the page asks about the new run then it also says these are not the current results and links back to them, with no second button', async () => {
    // Given
    const { fetchStub, succeed } = ownerChoosesRunRoutes();
    const page = renderPage();
    await clickRerun();
    await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([OWNERS_RERUN]));
    succeed();
    await waitFor(() => expect(page.navigation.replace).toHaveBeenCalledWith(NEW_RUN_PATH), {
      timeout: FOLLOW_TIMEOUT.timeout,
    });

    // When
    page.openAt(`?run=${NEW_RUN_ID}`);

    // Then
    expect(await screen.findByText(NEW_RUN_QUESTION)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: CURRENT_RESULTS_LINK })).toHaveAttribute(
      'href',
      LINK_PATH
    );
    expect(screen.queryByRole('button', { name: SHOW_ON_LINK })).not.toBeInTheDocument();
  });

  test('given the owner opens an earlier run by its link then the page offers to show it on the link, which saves it as the current run', async () => {
    // Given
    const { fetchStub } = ownerChoosesRunRoutes();
    const page = renderPage({ search: `?run=${EARLIER_RUN_ID}` });
    expect(await screen.findByRole('link', { name: CURRENT_RESULTS_LINK })).toBeInTheDocument();
    expect(screen.queryByText(NEW_RUN_QUESTION)).not.toBeInTheDocument();

    // When
    await userEvent.click(await screen.findByRole('button', { name: SHOW_ON_LINK }));

    // Then
    await waitFor(async () =>
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
        { current_run_id: EARLIER_RUN_ID, validation: null },
      ])
    );
    await waitFor(() => expect(page.navigation.replace).toHaveBeenLastCalledWith(LINK_PATH));
  });

  test('given the owner opens an earlier run while the re-run calculates then nothing is saved when it succeeds, and the page stays where it is', async () => {
    // Given: the re-run's answer is held
    const rerunAnswer = holdAnswer();
    const { fetchStub, succeed } = ownerChoosesRunRoutes({
      rerun: async () => {
        await rerunAnswer.released;
        return succeededNewReport();
      },
    });
    succeed();
    const page = renderPage();
    await clickRerun();
    await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([OWNERS_RERUN]));

    // When: the owner opens an earlier run, then the re-run succeeds
    page.openAt(`?run=${EARLIER_RUN_ID}`);
    await screen.findByRole('link', { name: CURRENT_RESULTS_LINK });
    expect(await screen.findByText(RECALCULATING)).toBeInTheDocument();
    rerunAnswer.release();
    await waitFor(
      () => expect(screen.queryByText(RECALCULATING)).not.toBeInTheDocument(),
      FOLLOW_TIMEOUT
    );
    await new Promise((resolve) => setTimeout(resolve, 300));

    // Then
    expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);
    expect(page.navigation.replace).not.toHaveBeenCalled();
    expect(screen.queryByText(NEW_RUN_QUESTION)).not.toBeInTheDocument();
    expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
  });

  test('given the owner makes an earlier run current while the re-run calculates then the page stays on it when the re-run succeeds, and asks nothing', async () => {
    // Given: the re-run's answer is held
    const rerunAnswer = holdAnswer();
    const { fetchStub, succeed } = ownerChoosesRunRoutes({
      rerun: async () => {
        await rerunAnswer.released;
        return succeededNewReport();
      },
    });
    succeed();
    const page = renderPage();
    await clickRerun();
    await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([OWNERS_RERUN]));
    page.openAt(`?run=${EARLIER_RUN_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: SHOW_ON_LINK }));
    await waitFor(() => expect(page.navigation.replace).toHaveBeenLastCalledWith(LINK_PATH));
    page.openAt('');

    // When: the re-run succeeds
    rerunAnswer.release();
    await waitFor(
      () => expect(screen.queryByText(RECALCULATING)).not.toBeInTheDocument(),
      FOLLOW_TIMEOUT
    );
    await new Promise((resolve) => setTimeout(resolve, 300));

    // Then
    expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
      { current_run_id: EARLIER_RUN_ID, validation: null },
    ]);
    expect(page.navigation.replace).not.toHaveBeenCalledWith(NEW_RUN_PATH);
    expect(screen.queryByText(NEW_RUN_QUESTION)).not.toBeInTheDocument();
    expect(screen.queryByText(NEW_LINE)).not.toBeInTheDocument();
  });

  test('given the owner leaves the new run without answering then the page does not ask again when they come back', async () => {
    // Given
    const { fetchStub, succeed } = ownerChoosesRunRoutes();
    const page = renderPage();
    await clickRerun();
    await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([OWNERS_RERUN]));
    succeed();
    await waitFor(() => expect(page.navigation.replace).toHaveBeenCalledWith(NEW_RUN_PATH), {
      timeout: FOLLOW_TIMEOUT.timeout,
    });
    page.openAt(`?run=${NEW_RUN_ID}`);
    expect(await screen.findByText(NEW_RUN_QUESTION)).toBeInTheDocument();

    // When: the owner opens an earlier run, then the new run again
    page.openAt(`?run=${EARLIER_RUN_ID}`);
    await screen.findByRole('button', { name: SHOW_ON_LINK });
    page.openAt(`?run=${NEW_RUN_ID}`);

    // Then
    expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: SHOW_ON_LINK })).toBeInTheDocument();
    expect(screen.queryByText(NEW_RUN_QUESTION)).not.toBeInTheDocument();
    expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);
  });

  test('given saving an earlier run as the current run fails then the page says the link still shows its current results', async () => {
    // Given
    ownerChoosesRunRoutes({ failFirstUpdate: true });
    renderPage({ search: `?run=${EARLIER_RUN_ID}` });

    // When
    await userEvent.click(await screen.findByRole('button', { name: SHOW_ON_LINK }));

    // Then
    expect(await screen.findByText('Could not show these results on the link')).toBeInTheDocument();
    expect(
      screen.getByText('The report’s link still shows its current results.')
    ).toBeInTheDocument();
    expect(screen.queryByText(/opens on its earlier results/)).not.toBeInTheDocument();
  });

  test('given saving a chosen run fails and the owner opens another run then the page says the chosen results are not on the link', async () => {
    // Given
    const { succeed } = ownerChoosesRunRoutes({ failFirstUpdate: true });
    succeed();
    const page = renderPage({ search: `?run=${EARLIER_RUN_ID}` });
    await userEvent.click(await screen.findByRole('button', { name: SHOW_ON_LINK }));
    await screen.findByText('Could not show these results on the link');

    // When
    page.openAt(`?run=${NEW_RUN_ID}`);

    // Then
    expect(
      await screen.findByText('Could not show the chosen results on the link')
    ).toBeInTheDocument();
    expect(
      screen.getByText('The report’s link still shows its current results.')
    ).toBeInTheDocument();
  });

  test('given no current run then the owner’s page starts the first run and saves it as the current run without asking', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      ...policyRoutes(),
      ...reportRoutes({
        currentRead: outOfDateReport,
        readByRun: { [NEW_RUN_ID]: succeededNewReport },
        rerun: succeededNewReport,
        currentRunId: null,
        ownerChoosesRun: true,
      }),
    });

    // When
    renderPage();

    // Then
    expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
    await waitFor(async () =>
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
        { current_run_id: NEW_RUN_ID, validation: null },
      ])
    );
    expect(screen.queryByText(NEW_RUN_QUESTION)).not.toBeInTheDocument();
  });

  test('given a standard saved report opened at an earlier run then the page offers no button to show it on the link', async () => {
    // Given
    stubPublicApiFetch({
      ...policyRoutes(),
      ...reportRoutes({
        currentRead: outOfDateReport,
        readByRun: { [EARLIER_RUN_ID]: earlierReport },
        ownerChoosesRun: false,
      }),
    });

    // When
    renderPage({ search: `?run=${EARLIER_RUN_ID}` });

    // Then
    expect(await screen.findByRole('link', { name: CURRENT_RESULTS_LINK })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: SHOW_ON_LINK })).not.toBeInTheDocument();
  });

  test('given a reader of someone else’s link opened at an earlier run then the page offers no button to show it on the link', async () => {
    // Given
    stubPublicApiFetch({
      ...policyRoutes(),
      ...reportRoutes({
        currentRead: outOfDateReport,
        readByRun: { [EARLIER_RUN_ID]: earlierReport },
        owner: false,
        ownerChoosesRun: true,
      }),
    });

    // When
    renderPage({ search: `?run=${EARLIER_RUN_ID}` });

    // Then
    expect(await screen.findByRole('link', { name: CURRENT_RESULTS_LINK })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: SHOW_ON_LINK })).not.toBeInTheDocument();
  });
});
