import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import { v2PolicyKey } from '@/libs/queryKeys';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  v2ErrorBody,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  ANY_VERSION_NOTICE,
  EARLIER_RUN_ID,
  EARLIER_WINDOW_RUN_ID,
  earlierReport,
  earlierWindow,
  failedOutOfDateReport,
  FOLLOW_TIMEOUT,
  holdAnswer,
  NEW_LINE,
  NEW_RUN_ID,
  NEW_VERSIONS_TEXT,
  NEW_WINDOW_RUN_ID,
  newWindow,
  OLD_LINE,
  OUT_OF_DATE,
  outOfDateNewReport,
  outOfDateReport,
  outOfDateWindow,
  pendingNewReport,
  policyRoutes,
  RECALCULATING_TITLE,
  reformPolicy,
  REMOVED_PARAMETER,
  reportRoutes,
  RERUN_BUTTON,
  rerunRequests,
  ROW_ID,
  runsPath,
  savedReportPath,
  savedReportUpdates,
  SECOND_NEW_RUN_ID,
  secondNewReport,
  succeededNewReport,
  UPDATING_TITLE,
  WINDOW_ROW_ID,
  windowRoutes,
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

/** The line under the update card: the versions it calculates on, and why it started. */
const UPDATING_NOTE =
  `Calculating on ${NEW_VERSIONS_TEXT}. A new version of the model has been released since ` +
  'this report was calculated. The results below are from the earlier run until the new one finishes.';
/** What API v2 answers when the simulation service refuses to start the run. */
const REFUSAL = 'The simulation service is unavailable.';
/** A run of what the saved report named before its owner changed it. */
const RUN_BEFORE_CHANGE_ID = '0d6f2f0e-6f0b-4c53-9a55-3f1d5e0b7a41';

interface RenderPageOptions {
  /** The session; null when sign-in is off and reports are saved only in this browser. */
  auth?: AuthContextValue | null;
  queryClient?: QueryClient;
  /** The link: a saved report's ID, or, without an account, a v2 report's own. */
  link?: string;
  search?: string;
}

function renderPage({
  auth = makeAuthValue(),
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  link = ROW_ID,
  search = '',
}: RenderPageOptions = {}) {
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const pageAt = (pageSearch: string) => {
    const page = (
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname: `/us/report/${link}`, search: pageSearch }}>
          <NavigationProvider value={navigation}>
            <FlagshipReportPage userReportId={link} />
          </NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    );
    return auth ? <AuthTestProvider value={auth}>{page}</AuthTestProvider> : page;
  };
  const { unmount, rerender } = render(pageAt(search));
  /** The same page, still open, at another query string, as after the reader follows a link. */
  const openAt = (nextSearch: string) => rerender(pageAt(nextSearch));
  return { queryClient, unmount, navigation, openAt };
}

/**
 * Waits until the page has read everything that decides whether it re-runs
 * by itself (the report's policy and the reader's saved report), and a
 * little longer, so a re-run it would send has been sent.
 */
async function waitForTheDecision(
  fetchStub: ReturnType<typeof stubPublicApiFetch>,
  rowId?: string
) {
  await waitFor(() =>
    expect(requestsTo(fetchStub, `/v2/policies/${V2_REFORM_POLICY_ID}`).length).toBeGreaterThan(0)
  );
  if (rowId) {
    await waitFor(() =>
      expect(requestsTo(fetchStub, savedReportPath(rowId)).length).toBeGreaterThan(0)
    );
  }
  await new Promise((resolve) => setTimeout(resolve, 150));
}

const AUTOMATIC_RERUN = {
  path: runsPath(V2_ECONOMY_REPORT_ID),
  body: { force: false, include_cliffs: false },
};

describe('FlagshipReportPage re-runs an out-of-date report when its owner opens it, on the API v2 routes', () => {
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

  describe("the owner's saved report, opened at its current run", () => {
    test('given its current run is out of date then the page re-runs it, keeps the stored results under the update card, then shows and saves the new run', async () => {
      // Given
      const rerunAnswer = holdAnswer();
      let newRunRead = pendingNewReport;
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: () => newRunRead() },
          rerun: async () => {
            await rerunAnswer.released;
            return pendingNewReport();
          },
        }),
      });

      // When
      renderPage();

      // Then: the re-run is sent by itself; until API v2 names its run, the notice stays without its button
      await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]));
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(within(notice).queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByText(UPDATING_TITLE)).not.toBeInTheDocument();

      // When
      rerunAnswer.release();

      // Then: the update card, over the stored results
      expect(await screen.findByText(UPDATING_TITLE)).toBeInTheDocument();
      expect(screen.getByText(UPDATING_NOTE)).toBeInTheDocument();
      expect(screen.queryByText(RECALCULATING_TITLE)).not.toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);

      // When
      newRunRead = succeededNewReport;

      // Then
      expect(await screen.findByText(NEW_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      expect(screen.queryByText(UPDATING_TITLE)).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: OUT_OF_DATE })).not.toBeInTheDocument();
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
      expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]);
    });

    test("given the owner's link names a run of the report before a change then the page re-runs the current one, as at the report's own link", async () => {
      // Given: the report, changed since, has no such run
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: pendingNewReport },
          rerun: pendingNewReport,
        }),
      });

      // When
      renderPage({ search: `?run=${RUN_BEFORE_CHANGE_ID}` });

      // Then
      await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]));
      expect(await screen.findByText(UPDATING_TITLE)).toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
    });

    test('given the re-run joins the run already shown then nothing changes and the page asks no more', async () => {
      // Given: the simulation service's workers already ran the stored run's versions
      const rerunAnswer = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          rerun: async () => {
            await rerunAnswer.released;
            return outOfDateReport();
          },
        }),
      });
      renderPage();
      await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]));

      // When
      rerunAnswer.release();

      // Then: no update card, no save, and the Re-run button is back
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(await within(notice).findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(screen.queryByText(UPDATING_TITLE)).not.toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([]);
      expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]);
    });

    test('given the re-run is refused then the stored results stay with the failure, and the page opened again in the same tab does not try again', async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          rerun: () => jsonResponse(v2ErrorBody(REFUSAL), 503),
        }),
      });
      const first = renderPage();

      // Then
      const failure = await screen.findByRole('alert');
      expect(failure).toHaveTextContent('The re-run failed');
      expect(failure).toHaveTextContent(REFUSAL);
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient });

      // Then
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      expect(await screen.findByRole('alert')).toHaveTextContent(REFUSAL);
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]);
    });

    test('given the owner opens an earlier run while the re-run calculates then the page stays on it, and the new run is still saved as current', async () => {
      // Given: the re-run's answer is held
      const rerunAnswer = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport, [EARLIER_RUN_ID]: earlierReport },
          rerun: async () => {
            await rerunAnswer.released;
            return succeededNewReport();
          },
        }),
      });
      const page = renderPage();
      await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]));

      // When: the owner opens an earlier run from the run history, then the re-run succeeds
      page.openAt(`?run=${EARLIER_RUN_ID}`);
      await screen.findByRole('link', { name: 'View the current results' });
      rerunAnswer.release();

      // Then
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(screen.queryByText(NEW_LINE)).not.toBeInTheDocument();
      expect(page.navigation.replace).not.toHaveBeenCalled();
    });

    test('given the page opened again before API v2 answers the re-run then it offers no second re-run, and shows the update card once answered', async () => {
      // Given
      const rerunAnswer = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          rerun: async () => {
            await rerunAnswer.released;
            return pendingNewReport();
          },
        }),
      });
      const first = renderPage();
      await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]));

      // When
      first.unmount();
      renderPage({ queryClient: first.queryClient });

      // Then
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(within(notice).queryByRole('button')).not.toBeInTheDocument();

      // When
      rerunAnswer.release();

      // Then
      expect(await screen.findByText(UPDATING_TITLE)).toBeInTheDocument();
      expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]);
    });

    test("given the owner opens an earlier run while the window's new years are read then the page stays on it, and the new run is still saved as current", async () => {
      // Given: the window's re-run succeeds at once, and its years at the new run are held
      const yearReads = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...windowRoutes({
          readByRun: {
            [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow,
            [NEW_WINDOW_RUN_ID]: newWindow,
            [EARLIER_WINDOW_RUN_ID]: earlierWindow,
          },
          rerun: newWindow,
          holdNewRunYears: yearReads,
        }),
      });
      const page = renderPage({ link: WINDOW_ROW_ID });
      await screen.findByText('Loading the new results');

      // When: the owner opens an earlier run, then the new years are read
      page.openAt(`?run=${EARLIER_WINDOW_RUN_ID}`);
      await screen.findByRole('link', { name: 'View the current results' });
      yearReads.release();

      // Then
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, WINDOW_ROW_ID)).toEqual([
          { current_run_id: NEW_WINDOW_RUN_ID, validation: null },
        ])
      );
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(screen.queryByText(NEW_LINE)).not.toBeInTheDocument();
      expect(page.navigation.replace).not.toHaveBeenCalled();
    });

    test('given the new run could not be saved after the owner opened an earlier run then the page says so, and Try again saves it without leaving that run', async () => {
      // Given: the re-run's answer is held, and the first save is refused
      const user = userEvent.setup();
      const rerunAnswer = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport, [EARLIER_RUN_ID]: earlierReport },
          rerun: async () => {
            await rerunAnswer.released;
            return succeededNewReport();
          },
          failFirstUpdate: true,
        }),
      });
      const page = renderPage();
      await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]));
      page.openAt(`?run=${EARLIER_RUN_ID}`);
      await screen.findByRole('link', { name: 'View the current results' });

      // When
      rerunAnswer.release();

      // Then
      const failure = await screen.findByRole('alert');
      expect(failure).toHaveTextContent('Could not save the new results to the report');

      // When
      await user.click(within(failure).getByRole('button', { name: 'Try again' }));

      // Then
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toHaveLength(2)
      );
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(page.navigation.replace).not.toHaveBeenCalled();
    });

    test("given an earlier re-run's save failed then a later re-run from the run it switched to still switches to its new run", async () => {
      // Given: the owner's link names the current run; the first re-run ends on a run still out of date, whose save is refused
      const user = userEvent.setup();
      const answers = [outOfDateNewReport, secondNewReport];
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: outOfDateNewReport, [SECOND_NEW_RUN_ID]: secondNewReport },
          rerun: () => (answers.shift() ?? secondNewReport)(),
          failFirstUpdate: true,
        }),
      });
      renderPage({ search: `?run=${V2_REPORT_RUN_ID}` });
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      await user.click(await within(notice).findByRole('button', { name: RERUN_BUTTON }));
      await screen.findByText('Could not save these results to the report');

      // When
      await user.click(
        await within(screen.getByRole('region', { name: OUT_OF_DATE })).findByRole('button', {
          name: RERUN_BUTTON,
        })
      );

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      expect(await rerunRequests(fetchStub)).toHaveLength(2);
    });

    test('given the owner opens an earlier run while the update card shows then the card no longer says the results below are the earlier run', async () => {
      // Given
      stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: pendingNewReport, [EARLIER_RUN_ID]: earlierReport },
          rerun: pendingNewReport,
        }),
      });
      const page = renderPage();
      expect(await screen.findByText(UPDATING_NOTE)).toBeInTheDocument();

      // When
      page.openAt(`?run=${EARLIER_RUN_ID}`);
      await screen.findByRole('link', { name: 'View the current results' });

      // Then
      expect(screen.getByText(UPDATING_TITLE)).toBeInTheDocument();
      expect(
        screen.getByText(
          `Calculating on ${NEW_VERSIONS_TEXT}. A new version of the model has been released since this report was calculated.`
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(/until the new one finishes/)).not.toBeInTheDocument();
    });

    test('given the new run could not be saved and the owner then opens an earlier run then the page says the new results were not saved, and Try again leaves that run', async () => {
      // Given: the re-run succeeds at once, and its first save is refused
      const user = userEvent.setup();
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport, [EARLIER_RUN_ID]: earlierReport },
          rerun: succeededNewReport,
          failFirstUpdate: true,
        }),
      });
      const page = renderPage();
      await screen.findByText('Could not save these results to the report');

      // When
      page.openAt(`?run=${EARLIER_RUN_ID}`);
      await screen.findByRole('link', { name: 'View the current results' });

      // Then
      const failure = await screen.findByRole('alert');
      expect(failure).toHaveTextContent('Could not save the new results to the report');

      // When
      await user.click(within(failure).getByRole('button', { name: 'Try again' }));

      // Then
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toHaveLength(2)
      );
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(page.navigation.replace).not.toHaveBeenCalled();
    });

    test('given the page opened again at an up-to-date run before API v2 answers the re-run then it says nothing is out of date', async () => {
      // Given
      const rerunAnswer = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: succeededNewReport },
          rerun: async () => {
            await rerunAnswer.released;
            return pendingNewReport();
          },
        }),
      });
      const first = renderPage();
      await waitFor(async () => expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]));

      // When: the owner opens a run on the current versions
      first.unmount();
      renderPage({ queryClient: first.queryClient, search: `?run=${NEW_RUN_ID}` });

      // Then
      expect(await screen.findByText(NEW_LINE)).toBeInTheDocument();
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(screen.queryByRole('region', { name: OUT_OF_DATE })).not.toBeInTheDocument();
      rerunAnswer.release();
    });

    test('given a budget window whose current run is out of date then the page re-runs the whole window, then shows and saves its new run', async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...windowRoutes({
          readByRun: { [V2_BUDGET_WINDOW_RUN_ID]: outOfDateWindow, [NEW_WINDOW_RUN_ID]: newWindow },
          rerun: newWindow,
        }),
      });

      // When
      renderPage({ link: WINDOW_ROW_ID });

      // Then: the new run answers as succeeded, so the page switches once its years are read
      expect(await screen.findByText(NEW_LINE, {}, { timeout: 3000 })).toBeInTheDocument();
      expect(await rerunRequests(fetchStub)).toEqual([
        {
          path: runsPath(V2_BUDGET_WINDOW_REPORT_ID),
          body: { force: false, include_cliffs: false },
        },
      ]);
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, WINDOW_ROW_ID)).toEqual([
          { current_run_id: NEW_WINDOW_RUN_ID, validation: null },
        ])
      );
    });
  });

  describe('pages that start no re-run by themselves', () => {
    test('given a first run that ends still out of date then the page saves it and sends no other request', async () => {
      // Given: a saved report with no current run, whose first run the workers calculate on the older versions
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({
          currentRunId: null,
          currentRead: outOfDateReport,
          readByRun: { [NEW_RUN_ID]: outOfDateNewReport },
          rerun: outOfDateNewReport,
        }),
      });

      // When
      renderPage();

      // Then
      await waitFor(async () =>
        expect(await savedReportUpdates(fetchStub, ROW_ID)).toEqual([
          { current_run_id: NEW_RUN_ID, validation: null },
        ])
      );
      await screen.findByRole('region', { name: OUT_OF_DATE });
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(await rerunRequests(fetchStub)).toEqual([AUTOMATIC_RERUN]);
      expect(await savedReportUpdates(fetchStub, ROW_ID)).toHaveLength(1);
    });

    test("given the owner's link names a run then it shows that run, out of date, with the Re-run button", async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({ currentRead: outOfDateReport, rerun: pendingNewReport }),
      });

      // When
      renderPage({ search: `?run=${V2_REPORT_RUN_ID}` });

      // Then
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(await within(notice).findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test("given a reader of someone else's shared link then it shows no out-of-date notice and no re-run", async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({ currentRead: outOfDateReport, owner: false, rerun: pendingNewReport }),
      });

      // When
      renderPage();

      // Then
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test('given a report saved only in this browser then it shows out of date, with the Re-run button', async () => {
      // Given
      await new LocalStorageFlagshipReportStore().create({
        countryId: 'us',
        apiReportId: null,
        reportId: V2_ECONOMY_REPORT_ID,
        reportRunId: V2_REPORT_RUN_ID,
        title: 'Larger Child Tax Credit',
        sourceNote: null,
        year: '2026',
      });
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        ...reportRoutes({ currentRead: outOfDateReport, rerun: pendingNewReport }),
      });

      // When: its link names no run, so the page shows the report's newest run
      renderPage({ auth: null, link: V2_ECONOMY_REPORT_ID });

      // Then
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(await within(notice).findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
      await waitForTheDecision(fetchStub);
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test('given a policy that sets a parameter the model no longer has then the page names it, with no out-of-date notice and no Re-run button', async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes([REMOVED_PARAMETER]),
        ...reportRoutes({ currentRead: outOfDateReport, rerun: pendingNewReport }),
      });

      // When
      renderPage();

      // Then
      const missing = await screen.findByRole('alert');
      expect(missing).toHaveTextContent(
        'This report cannot be run, because it changes a parameter that PolicyEngine’s model no longer has:'
      );
      expect(within(missing).getByText(REMOVED_PARAMETER)).toBeInTheDocument();
      expect(missing).toHaveTextContent('Its stored results are shown as they were calculated.');
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();
      expect(screen.getByText(OLD_LINE)).toBeInTheDocument();
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test('given a policy whose parameters API v2 could not check then nothing re-runs by itself, and the Re-run button stays', async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(null),
        ...reportRoutes({ currentRead: outOfDateReport, rerun: pendingNewReport }),
      });

      // When
      renderPage();

      // Then
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(await within(notice).findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test('given the policy check not answered yet then no out-of-date notice shows, nor once the policy is found unrunnable', async () => {
      // Given: the reform's policy is answered only when the test releases it
      const policyAnswer = holdAnswer();
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        [`/v2/policies/${V2_REFORM_POLICY_ID}`]: async () => {
          await policyAnswer.released;
          return jsonResponse(v2ItemEnvelope(reformPolicy([REMOVED_PARAMETER])));
        },
        ...reportRoutes({ currentRead: outOfDateReport, rerun: pendingNewReport }),
      });

      // When
      renderPage();

      // Then
      expect(await screen.findByText(OLD_LINE)).toBeInTheDocument();
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();

      // When
      policyAnswer.release();

      // Then
      expect(await screen.findByRole('alert')).toHaveTextContent(REMOVED_PARAMETER);
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test('given the policy could not be read then nothing re-runs by itself, and the Re-run button stays', async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
          jsonResponse(v2ErrorBody('The policy could not be read.'), 503),
        ...reportRoutes({ currentRead: outOfDateReport, rerun: pendingNewReport }),
      });

      // When
      renderPage();

      // Then
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(await within(notice).findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test('given a policy read that failed being read again then the Re-run button stays while it is', async () => {
      // Given: the policy's first read fails; its second is held, then fails too
      const secondRead = holdAnswer();
      let policyReads = 0;
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        [`/v2/policies/${V2_REFORM_POLICY_ID}`]: async () => {
          policyReads += 1;
          if (policyReads > 1) {
            await secondRead.released;
          }
          return jsonResponse(v2ErrorBody('The policy could not be read.'), 503);
        },
        ...reportRoutes({ currentRead: outOfDateReport, rerun: pendingNewReport }),
      });
      const { queryClient } = renderPage();
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      await within(notice).findByRole('button', { name: RERUN_BUTTON });

      // When: the policy is read again, as when the tab gets the focus back
      void queryClient.refetchQueries({ queryKey: v2PolicyKey('us', V2_REFORM_POLICY_ID) });
      await waitFor(() => expect(policyReads).toBe(2));
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Then
      expect(
        within(screen.getByRole('region', { name: OUT_OF_DATE })).getByRole('button', {
          name: RERUN_BUTTON,
        })
      ).toBeInTheDocument();
      secondRead.release();
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test('given the policy read failing while it is tried again then the Re-run button shows after its first failure, and nothing re-runs by itself', async () => {
      // Given: as in the app, each read is tried again after a failure (here, slowly)
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes(),
        [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
          jsonResponse(v2ErrorBody('The policy could not be read.'), 503),
        ...reportRoutes({ currentRead: outOfDateReport, rerun: pendingNewReport }),
      });

      // When
      renderPage({
        queryClient: new QueryClient({
          defaultOptions: { queries: { retry: 3, retryDelay: 60_000 } },
        }),
      });

      // Then
      const notice = await screen.findByRole('region', { name: OUT_OF_DATE });
      expect(await within(notice).findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });

    test('given a failed current run whose policy sets a parameter the model no longer has then the page names it, with no way to run it again', async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        ...policyRoutes([REMOVED_PARAMETER]),
        ...reportRoutes({ currentRead: failedOutOfDateReport, rerun: pendingNewReport }),
      });

      // When
      renderPage();

      // Then
      const missing = await screen.findByRole('alert');
      expect(missing).toHaveTextContent('This report cannot be run');
      expect(within(missing).getByText(REMOVED_PARAMETER)).toBeInTheDocument();
      await waitForTheDecision(fetchStub, ROW_ID);
      expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
      expect(await rerunRequests(fetchStub)).toEqual([]);
    });
  });
});
