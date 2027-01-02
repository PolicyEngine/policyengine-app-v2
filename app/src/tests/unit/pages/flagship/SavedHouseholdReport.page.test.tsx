import { useEffect } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@test-utils';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { V2HouseholdCalculationOutput } from '@/api/v2HouseholdCalculations';
import {
  V2HouseholdReportFailedError,
  V2HouseholdReportNotRunError,
  V2HouseholdReportOutOfDateError,
  V2NotHouseholdReportError,
  type V2HouseholdReportItem,
} from '@/api/v2HouseholdReports';
import { V2ApiError } from '@/api/v2UserClient';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { v2ReportQueryKeys } from '@/hooks/useV2Reports';
import {
  clearDraftReform,
  getDraftReform,
  markDraftRun,
  startDraftReform,
} from '@/libs/draftReform';
import { householdResultRowVariables } from '@/libs/flagship/householdRun';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';
import SavedHouseholdReportPage from '@/pages/flagship/SavedHouseholdReport.page';
import metadataReducer from '@/reducers/metadataReducer';
import {
  US_INCOME_ELASTICITY,
  US_INCOME_ELASTICITY_ID,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { TEST_CURRENT_LAW_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  REPLACEMENT_V2_DYNAMIC_ID,
  V2_DYNAMIC_ID,
  v2DynamicItem,
} from '@/tests/fixtures/api/savedDynamicMocks';
import {
  calculationOutput,
  US_SINGLE_PARENT_REFORM_SITUATION,
  V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
  V2_CALCULATION_POLICYENGINE_VERSION,
  V2_SPM_CONFIG,
  V2_SPM_PROVENANCE,
} from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import {
  householdReportItem,
  outOfDateHouseholdReportItem,
  rerunHouseholdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
  V2_HOUSEHOLD_RERUN_ID,
  V2_OLDER_HOUSEHOLD_VERSIONS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import { saveComparedReform } from '@/tests/fixtures/hooks/comparedReformMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { ARCHIVE_TEXT } from '@/tests/fixtures/hooks/useArchiveReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { A_MINUTE_LATER_MS, returnToWindowLater } from '@/tests/fixtures/hooks/windowFocusMocks';
import {
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import {
  ANY_VERSION_NOTICE,
  REMOVED_PARAMETER,
  UPDATING_TITLE,
} from '@/tests/fixtures/pages/flagship/reportAutomaticRerunMocks';
import {
  CTC_AMOUNT,
  V2_REFORM_POLICY,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';
import { subscribeToEvents } from '@/utils/analytics';

/**
 * A saved household report, opened by its link: with accounts, a saved
 * report's ID, shown at the run `?run=` names, else at the saved report's
 * current run; without accounts, the household report's own ID, at the run
 * `?run=` names, else at its newest run. No route renders it before the
 * switch.
 */

const SAVED_REPORT_ID = 'abababab-abab-4bab-8bab-abababababab';
const SAVED_REPORT_NAME = 'Our family under the EITC bill';
/** The card of the report's headline numbers, the first of its results: it opens the Net income tab. */
const RESULT_CARD = 'Explore net income';
/** The `?tab=` value of the Net income tab. */
const NET_INCOME_TAB = 'net-income';
/** Who the report's household is and its year, as its cover says it. */
const HOUSEHOLD_SUMMARY = `Single · 1 child · California · ${V2_CODEC_YEAR}`;
/** The .py version of the report's run, as its cover says it. */
const RUN_VERSION = `policyengine.py v. ${V2_CALCULATION_POLICYENGINE_VERSION}`;
/** A saved reform the report is compared with, in place of current law. */
const BASELINE_POLICY_ID = 'f0000000-0000-4000-8000-000000000001';
const BASELINE_REFORM_NAME = 'A smaller credit';
/** A run of the report other than the saved report's current one. */
const OTHER_RUN_ID = 'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd';
/** The report's reform policy (`/v2/policies`); its baseline is current law, which has none. */
const REFORM_POLICY_ID = householdReportItem().reform_simulation?.policy_id as string;
/** The reform policy as API v2 answers it: a larger Child Tax Credit. */
const reformPolicyItem = { ...V2_REFORM_POLICY, id: REFORM_POLICY_ID };

let mockIsAccount = true;
/** The reader's own saved report the link names; null for a reader who isn't its owner. */
let mockOwnRecord: FlagshipReportRecord | null = null;
/**
 * The reader's own saved report could not be read, on both tries: no longer
 * pending, failed, with no record, as TanStack Query reports it.
 */
let mockOwnRecordFailed = false;
let mockIsAdmin = false;
const mockSharedReport = vi.fn();
const mockUpdateRecord = vi.fn();
const mockWaitForReport = vi.fn();
const mockCompleteReport = vi.fn();
const mockFetchNewestRun = vi.fn();
const mockFetchReport = vi.fn();
const mockRerunReport = vi.fn();
const mockListRuns = vi.fn();
const mockFetchStoredHousehold = vi.fn();
const mockFetchPolicy = vi.fn();
const mockFetchDynamic = vi.fn();
/** Each run's read for the Run history (`fetchV2HouseholdReport`). */
const mockFetchHouseholdRun = vi.fn();
/**
 * Whether the model assumptions' category has loaded, as on API v2's
 * routes: on API v1's, which these tests use, it is empty, so the
 * dynamics' section can't name their parameters.
 */
let mockModelAssumptionsLoaded = false;

/**
 * App v3 on API v1's routes: V3_API_ROUTES is 'v1', so the parameters the
 * Policy changes card names are the store's, not loaded from API v2's catalog.
 * The page itself says its sections calculate on API v2 at either setting.
 */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useFlagshipReportStore: () => ({
    store: { update: mockUpdateRecord },
    isAccount: mockIsAccount,
    scope: 'test',
  }),
  useSharedReport: (link: string | undefined) => mockSharedReport(link),
  useReportRecordQuery: () => ({
    data: mockOwnRecordFailed ? undefined : mockOwnRecord,
    isLoading: false,
    isPending: false,
    isError: mockOwnRecordFailed,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/api/v2ReportRuns', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2ReportRuns')>()),
  rerunV2HouseholdReport: (...args: unknown[]) => mockRerunReport(...args),
  listV2ReportRuns: (...args: unknown[]) => mockListRuns(...args),
}));
vi.mock('@/hooks/useV2ReportRuns', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV2ReportRuns')>()),
  useIsAdminUser: () => mockIsAdmin,
}));
vi.mock('@/api/v2HouseholdReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdReports')>()),
  waitForV2HouseholdReport: (...args: unknown[]) => mockWaitForReport(...args),
  completeV2HouseholdReport: (...args: unknown[]) => mockCompleteReport(...args),
  fetchV2HouseholdReport: (...args: unknown[]) => mockFetchHouseholdRun(...args),
}));
vi.mock('@/api/v2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Reports')>()),
  fetchNewestV2ReportRun: (...args: unknown[]) => mockFetchNewestRun(...args),
  fetchV2Report: (...args: unknown[]) => mockFetchReport(...args),
}));
vi.mock('@/api/v2Households', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Households')>()),
  fetchV2Household: (...args: unknown[]) => mockFetchStoredHousehold(...args),
}));
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  fetchV2PolicyItem: (...args: unknown[]) => mockFetchPolicy(...args),
}));
vi.mock('@/api/v2Dynamics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Dynamics')>()),
  fetchV2DynamicItem: (...args: unknown[]) => mockFetchDynamic(...args),
}));
vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>();
  return {
    ...original,
    useV3ModelAssumptions: () =>
      mockModelAssumptionsLoaded ? loadedUsModelAssumptions() : original.useV3ModelAssumptions(),
  };
});
let mockVariablesStatus: 'ready' | 'loading' | 'error' = 'ready';
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: mockVariablesStatus, message: null, retry: vi.fn() }),
}));
// The breakdowns, tested on their own: a stand-in shows the policies they
// are given, the API it is told the report's policies are on, and when the
// calculation of the charts across earnings started. Like them, it says when
// one of the charts opens.
vi.mock('@/components/flagship/report/household/HouseholdBreakdowns', async (importOriginal) => {
  const { useReportCalculationRoutes } = await import('@/contexts/ReportCalculationRoutesContext');
  return {
    ...(await importOriginal<
      typeof import('@/components/flagship/report/household/HouseholdBreakdowns')
    >()),
    default: function BreakdownStandIn({
      view,
      source,
      variationStartedAt,
      onVariationOpen,
      onVariationRestart,
    }: {
      view: string;
      source: { baselinePolicyId: string; reformPolicyId: string };
      variationStartedAt?: number;
      onVariationOpen?: () => void;
      onVariationRestart?: () => void;
    }) {
      const isChart = view !== 'net-income';
      useEffect(() => {
        if (isChart) {
          onVariationOpen?.();
        }
      }, [isChart, onVariationOpen]);
      return (
        <>
          {isChart && (
            <button type="button" onClick={onVariationRestart}>
              {`${view} calculating since ${variationStartedAt}`}
            </button>
          )}
          <div aria-label="Breakdown">{`${source.baselinePolicyId} · ${source.reformPolicyId}`}</div>
          <div>{`Breakdowns calculate on API ${useReportCalculationRoutes()}`}</div>
        </>
      );
    },
  };
});

/** The saved report, naming the household report and its current run. */
function savedReportRecord(
  reportRunId: string | null = V2_HOUSEHOLD_REPORT_IDS.RUN
): FlagshipReportRecord {
  return {
    id: SAVED_REPORT_ID,
    countryId: 'us',
    apiReportId: null,
    reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
    reportRunId,
    title: SAVED_REPORT_NAME,
    sourceNote: null,
    year: V2_CODEC_YEAR,
    createdAt: '2026-12-03T10:00:00Z',
  };
}

/**
 * The saved report as anyone holding its link reads it, naming the report,
 * its current run and, when it has one, the saved reform it is compared with.
 */
function sharedReport(
  reportRunId: string | null = V2_HOUSEHOLD_REPORT_IDS.RUN,
  baselineReform: { name: string | null } | null = null
) {
  return {
    data: { record: savedReportRecord(reportRunId), baselineReform },
    isLoading: false,
    isError: false,
  };
}

/**
 * The re-run tests' model has one variable: net income, the Summary's
 * headline, whose tree has no parts here, so it is all the Summary reads.
 * The other tests' model has none.
 */
const SUMMARY_VARIABLES = ['household_net_income'];
let modelVariables: Record<string, unknown> = {};
const summaryModelVariables = {
  household_net_income: {
    name: 'household_net_income',
    entity: 'household',
    label: 'Net income',
    adds: [],
    subtracts: [],
  },
};

/**
 * The page at its link's path with the query string `search`. Returns the
 * navigation it was given, `openAt`, which shows it at another query
 * string, as following an address the page pushed does, and `openAtRun`,
 * which shows it at a run's own link.
 */
function renderSavedReport({
  link,
  runId = null,
  linkRunReplaced,
  search = '',
  linkPageRead,
}: {
  link: string;
  runId?: string | null;
  linkRunReplaced?: boolean;
  search?: string;
  /** The report as the link page read it before it drew this page. */
  linkPageRead?: V2HouseholdReportItem;
}) {
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentLawId: TEST_CURRENT_LAW_ID,
        variables: modelVariables,
      },
    },
  });
  const queryClient = testQueryClient();
  if (linkPageRead) {
    queryClient.setQueryData(
      v2ReportQueryKeys.report('us', linkPageRead.id, linkPageRead.run!.id),
      linkPageRead
    );
  }
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const pageAtRun = (pageSearch: string, pageRunId: string | null) => (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <NavigationProvider value={navigation}>
          <LocationProvider value={{ pathname: `/us/report/${link}`, search: pageSearch }}>
            <SavedHouseholdReportPage
              countryId="us"
              link={link}
              runId={pageRunId}
              linkRunReplaced={linkRunReplaced}
            />
          </LocationProvider>
        </NavigationProvider>
      </QueryClientProvider>
    </Provider>
  );
  const pageAt = (pageSearch: string) => pageAtRun(pageSearch, runId);
  const view = render(pageAt(search));
  return {
    navigation,
    queryClient,
    openAt: (nextSearch: string) => view.rerender(pageAt(nextSearch)),
    /** Shows the page at a run's own link (`?run=`), as following the page's move there does. */
    openAtRun: (nextRunId: string) => view.rerender(pageAtRun(`?run=${nextRunId}`, nextRunId)),
  };
}

/** The run each read of the report asked for. */
function runsRead(): (string | null)[] {
  return mockWaitForReport.mock.calls.map(([, , runId]) => runId as string | null);
}

/** The page's cover: the report's name, its household and run, and the reader's buttons. */
function reportCover(): HTMLElement {
  return screen.getByRole('heading', { level: 1, name: SAVED_REPORT_NAME }).closest('header')!;
}

/** Whether `later` comes after `earlier` on the page. */
function comesAfter(later: Element, earlier: Element): boolean {
  return !!(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
}

/** The report compared with a saved reform, whose policy sets the reform's own credit to $2,250. */
function compareWithSavedReform(name: string | null) {
  const report = householdReportItem();
  mockSharedReport.mockReturnValue(
    sharedReport(V2_HOUSEHOLD_REPORT_IDS.RUN, name ? { name } : null)
  );
  mockWaitForReport.mockResolvedValue({
    ...report,
    baseline_simulation: { ...report.baseline_simulation!, policy_id: BASELINE_POLICY_ID },
  });
  const [creditIncrease] = reformPolicyItem.parameter_values;
  mockFetchPolicy.mockImplementation(async (_countryId: string, policyId: string) =>
    policyId === BASELINE_POLICY_ID
      ? {
          ...reformPolicyItem,
          id: BASELINE_POLICY_ID,
          parameter_values: [{ ...creditIncrease, value: 2250 }],
        }
      : reformPolicyItem
  );
}

/** The headings of the "Policy changes" table's columns. */
async function policyColumnHeadings(): Promise<(string | null)[]> {
  const table = await screen.findByRole('table', { name: 'Policy changes' });
  return within(table)
    .getAllByRole('columnheader')
    .map((heading) => heading.textContent);
}

describe('SavedHouseholdReportPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mockIsAccount = true;
    mockOwnRecord = null;
    mockOwnRecordFailed = false;
    mockIsAdmin = false;
    modelVariables = {};
    mockVariablesStatus = 'ready';
    mockSharedReport.mockReturnValue(sharedReport());
    mockUpdateRecord.mockResolvedValue(undefined);
    mockWaitForReport.mockResolvedValue(householdReportItem());
    mockRerunReport.mockResolvedValue(rerunHouseholdReportItem('pending'));
    // The re-run's new run, read while it calculates: still running unless a test says.
    mockFetchReport.mockResolvedValue(rerunHouseholdReportItem('running'));
    mockListRuns.mockResolvedValue({
      report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      kind: 'household',
      items: [householdReportItem().run],
      current_versions: householdReportItem().current_versions,
    });
    mockCompleteReport.mockImplementation(async (report: unknown) => report);
    mockFetchNewestRun.mockResolvedValue({ kind: 'household', runId: OTHER_RUN_ID });
    mockFetchStoredHousehold.mockResolvedValue(
      storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data)
    );
    mockFetchPolicy.mockResolvedValue(reformPolicyItem);
    mockFetchDynamic.mockResolvedValue(v2DynamicItem());
    // The Run history's read of each run: the re-run's, else the saved report's run.
    mockFetchHouseholdRun.mockImplementation(
      async (_countryId: string, _reportId: string, { runId }: { runId?: string | null } = {}) =>
        runId === V2_HOUSEHOLD_RERUN_ID
          ? rerunHouseholdReportItem('succeeded')
          : householdReportItem()
    );
    mockModelAssumptionsLoaded = false;
  });

  test("given a saved report's link then its report is read at the saved report's current run, and shows under its name", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByRole('heading', { name: SAVED_REPORT_NAME })).toBeInTheDocument();
    const result = await screen.findByRole('button', { name: RESULT_CARD });
    expect(result).toHaveTextContent('Annual net income after the reform');
    expect(mockSharedReport).toHaveBeenCalledWith(SAVED_REPORT_ID);
    expect(runsRead()).toEqual([V2_HOUSEHOLD_REPORT_IDS.RUN]);
    expect(mockWaitForReport.mock.calls[0][1]).toBe(V2_HOUSEHOLD_REPORT_IDS.REPORT);
  });

  test.each([
    { ranFor: 'this report', runReport: SAVED_REPORT_ID, draftLeft: false },
    { ranFor: 'another report', runReport: 'another-report', draftLeft: true },
  ])(
    "given Build's draft ran for $ranFor then the draft is left: $draftLeft",
    async ({ runReport, draftLeft }) => {
      // Given
      const { startedAt } = startDraftReform('us', 'manual');
      markDraftRun(runReport, startedAt);

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('button', { name: RESULT_CARD });
      expect(getDraftReform() !== null).toBe(draftLeft);
      clearDraftReform();
    }
  );

  test("given a saved report's link naming another run then that run is read", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID, runId: OTHER_RUN_ID });

    // Then
    await screen.findByRole('button', { name: RESULT_CARD });
    expect(runsRead()).toEqual([OTHER_RUN_ID]);
  });

  test("given a link without accounts and without a run then the report's newest run is read", async () => {
    // Given
    mockIsAccount = false;

    // When
    renderSavedReport({ link: V2_HOUSEHOLD_REPORT_IDS.REPORT });

    // Then
    await screen.findByRole('button', { name: RESULT_CARD });
    expect(mockFetchNewestRun).toHaveBeenCalledWith('us', V2_HOUSEHOLD_REPORT_IDS.REPORT);
    expect(runsRead()).toEqual([OTHER_RUN_ID]);
    expect(mockSharedReport).not.toHaveBeenCalledWith(V2_HOUSEHOLD_REPORT_IDS.REPORT);
  });

  test('given a link without accounts naming a run then that run is read, and the newest is not looked up', async () => {
    // Given
    mockIsAccount = false;

    // When
    renderSavedReport({ link: V2_HOUSEHOLD_REPORT_IDS.REPORT, runId: V2_HOUSEHOLD_REPORT_IDS.RUN });

    // Then
    await screen.findByRole('button', { name: RESULT_CARD });
    expect(runsRead()).toEqual([V2_HOUSEHOLD_REPORT_IDS.RUN]);
    expect(mockFetchNewestRun).not.toHaveBeenCalled();
  });

  test('given a saved report with no current run then it says it has no results yet, not that the report was never calculated, and reads nothing', async () => {
    // Given
    mockSharedReport.mockReturnValue(sharedReport(null));

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByText('Not calculated yet')).toBeInTheDocument();
    expect(screen.getByText('This saved report has no results yet.')).toBeInTheDocument();
    expect(mockWaitForReport).not.toHaveBeenCalled();
  });

  test('given a link no saved report has then the report is not found', async () => {
    // Given
    mockSharedReport.mockReturnValue({ data: null, isLoading: false, isError: false });

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByText('Report not found')).toBeInTheDocument();
  });

  test('given a link without accounts to a report of another kind then it says it is not a household report', async () => {
    // Given
    mockIsAccount = false;
    mockFetchNewestRun.mockResolvedValue({ kind: 'economy', runId: OTHER_RUN_ID });

    // When
    renderSavedReport({ link: V2_HOUSEHOLD_REPORT_IDS.REPORT });

    // Then
    expect(await screen.findByText('This is not a household report')).toBeInTheDocument();
    expect(mockWaitForReport).not.toHaveBeenCalled();
  });

  test("given a report whose run failed, opened by a reader who isn't its owner, then it says why, and Try again only reloads the page", async () => {
    // Given
    const reason = 'The model has no input named eitc_bonus.';
    mockWaitForReport.mockRejectedValue(
      new V2HouseholdReportFailedError(reason, householdReportItem('failed'))
    );
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const user = userEvent.setup();
    renderSavedReport({ link: SAVED_REPORT_ID });
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.queryByText('Technical details')).not.toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: /Try again/ }));

    // Then
    expect(reload).toHaveBeenCalledOnce();
    expect(mockRerunReport).not.toHaveBeenCalled();
  });

  test('given a report read with no run then it says the report has not been calculated', async () => {
    // Given
    mockWaitForReport.mockRejectedValue(new V2HouseholdReportNotRunError());

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByText('Not calculated yet')).toBeInTheDocument();
  });

  test('given a saved report naming a report of another kind then it says it is not a household report', async () => {
    // Given
    mockWaitForReport.mockRejectedValue(new V2NotHouseholdReportError());

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByText('This is not a household report')).toBeInTheDocument();
  });

  test('given the report could not be read then Try again reads it again', async () => {
    // Given
    mockWaitForReport
      .mockRejectedValueOnce(new V2ApiError(503, 'The simulation service is unavailable.'))
      .mockResolvedValue(householdReportItem());
    const user = userEvent.setup();
    renderSavedReport({ link: SAVED_REPORT_ID });

    // When
    await user.click(await screen.findByRole('button', { name: /Try again/ }));

    // Then
    expect(await screen.findByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
  });

  test('given a calculated report then no SPM methodology footnote shows', async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    await screen.findByRole('button', { name: RESULT_CARD });
    expect(screen.queryByLabelText(/SPM .* methodology/)).not.toBeInTheDocument();
    expect(screen.queryByText('Supplemental Poverty Measure methodology')).not.toBeInTheDocument();
  });

  test("given a report of current law against a reform then the breakdowns compare the report's own policies", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${NET_INCOME_TAB}` });

    // Then
    expect(await screen.findByLabelText('Breakdown')).toHaveTextContent(
      `${TEST_CURRENT_LAW_ID} · ${householdReportItem().reform_simulation?.policy_id}`
    );
  });

  test("given a saved report then its breakdowns are told the report's policies are on API v2, whatever V3_API_ROUTES is", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${NET_INCOME_TAB}` });

    // Then
    expect(await screen.findByText(/^Breakdowns calculate on API v[12]$/)).toHaveTextContent(
      'Breakdowns calculate on API v2'
    );
  });

  test("given a saved report then its Policy changes card shows the reform's changes, read from the report's own policy", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy changes' });
    expect(await within(policy).findByText(CTC_AMOUNT)).toBeInTheDocument();
    // Current law has no policy to read.
    expect(mockFetchPolicy.mock.calls).toEqual([['us', REFORM_POLICY_ID]]);
  });

  test('given a saved report then its Policy changes card has that heading', async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy changes' });
    expect(within(policy).getByRole('heading', { level: 2, name: 'Policy changes' })).toBeVisible();
  });

  test("given the report's policy could not be read then the Policy changes card says so, and Try again reads it again", async () => {
    // Given
    mockFetchPolicy
      .mockRejectedValueOnce(new V2ApiError(503, 'API v2 is unavailable.'))
      .mockResolvedValue(reformPolicyItem);
    const user = userEvent.setup();
    renderSavedReport({ link: SAVED_REPORT_ID });
    const policy = await screen.findByRole('region', { name: 'Policy changes' });
    expect(await within(policy).findByText('Could not load the parameters')).toBeInTheDocument();

    // When
    await user.click(within(policy).getByRole('button', { name: /Try again/ }));

    // Then
    expect(await within(policy).findByText(CTC_AMOUNT)).toBeInTheDocument();
  });

  test('given a saved report then the run read is completed with any variables the page reads that it lacks', async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    await screen.findByRole('button', { name: RESULT_CARD });
    expect(mockCompleteReport).toHaveBeenCalledWith(
      householdReportItem(),
      expect.any(Array),
      expect.anything()
    );
  });

  test("given the owner's older run that lacks variables the page reads then its stored result shows, with a notice that a re-run shows every figure", async () => {
    // Given: the run's versions are older than the current ones, so no extra calculation runs
    mockOwnRecord = savedReportRecord();
    mockCompleteReport.mockRejectedValue(
      new V2HouseholdReportOutOfDateError(householdReportItem(), ['eitc'])
    );

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
    expect(
      screen.getByText(/calculated on an older version of the model, so some of its figures/)
    ).toHaveTextContent('Re-run it to see every figure.');
  });

  test("given someone else's shared report with an older run that lacks variables the page reads then the older-version notice does not ask for a re-run", async () => {
    // Given
    mockCompleteReport.mockRejectedValue(
      new V2HouseholdReportOutOfDateError(householdReportItem(), ['eitc'])
    );

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(
      await screen.findByText(/calculated on an older version of the model, so some of its figures/)
    ).not.toHaveTextContent('Re-run it');
  });

  test('given a policy that sets a parameter the model no longer has then a notice names it, above the stored result', async () => {
    // Given
    mockFetchPolicy.mockResolvedValue({
      ...reformPolicyItem,
      missing_parameters: [REMOVED_PARAMETER],
    });

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    const missing = await screen.findByRole('alert');
    expect(missing).toHaveTextContent(
      'This report cannot be run, because it changes a parameter that PolicyEngine’s model no longer has:'
    );
    expect(within(missing).getByText(REMOVED_PARAMETER)).toBeInTheDocument();
    expect(missing).toHaveTextContent('Its stored results are shown as they were calculated.');
    const result = screen.getByRole('button', { name: RESULT_CARD });
    expect(missing.compareDocumentPosition(result) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('given a calculating report whose policy sets a parameter the model no longer has then nothing speaks of its stored results', async () => {
    // Given
    mockWaitForReport.mockReturnValue(new Promise(() => {}));
    mockFetchPolicy.mockResolvedValue({
      ...reformPolicyItem,
      missing_parameters: [REMOVED_PARAMETER],
    });

    // When
    renderSavedReport({ link: SAVED_REPORT_ID, linkPageRead: householdReportItem('running') });

    // Then
    expect(await screen.findByText('Calculating this household report')).toBeInTheDocument();
    await waitFor(() => expect(mockFetchPolicy).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('given an older run whose policy sets a parameter the model no longer has then the older-version notice does not ask for a re-run', async () => {
    // Given
    mockCompleteReport.mockRejectedValue(
      new V2HouseholdReportOutOfDateError(householdReportItem(), ['eitc'])
    );
    mockFetchPolicy.mockResolvedValue({
      ...reformPolicyItem,
      missing_parameters: [REMOVED_PARAMETER],
    });

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(REMOVED_PARAMETER);
    expect(
      screen.getByText(/calculated on an older version of the model, so some of its figures/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Re-run it/)).not.toBeInTheDocument();
  });

  test("given the owner's older run whose policy hasn't been read yet then the older-version notice asks for a re-run only once the policy shows none missing", async () => {
    // Given: the policy is read only after the run's extra calculation has been refused
    mockOwnRecord = savedReportRecord();
    mockCompleteReport.mockRejectedValue(
      new V2HouseholdReportOutOfDateError(householdReportItem(), ['eitc'])
    );
    let answerPolicyRead: (
      policy: typeof reformPolicyItem & { missing_parameters: string[] | null }
    ) => void = () => {};
    mockFetchPolicy.mockReturnValue(
      new Promise((resolve) => {
        answerPolicyRead = resolve;
      })
    );

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    const olderVersionText = /calculated on an older version of the model, so some of its figures/;
    expect(await screen.findByText(olderVersionText)).not.toHaveTextContent('Re-run it');
    await act(async () => answerPolicyRead({ ...reformPolicyItem, missing_parameters: [] }));
    await waitFor(() =>
      expect(screen.getByText(olderVersionText)).toHaveTextContent('Re-run it to see every figure.')
    );
  });

  test('given a policy whose parameters API v2 could not check then no missing-parameters notice shows', async () => {
    // Given: the model's catalog is unpublished, so nothing was checked
    mockFetchPolicy.mockResolvedValue({ ...reformPolicyItem, missing_parameters: null });

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy changes' });
    expect(await within(policy).findByText(CTC_AMOUNT)).toBeInTheDocument();
    expect(screen.queryByText(/cannot be run/)).not.toBeInTheDocument();
  });

  test("given the model's variables still loading then the run read is not completed yet", async () => {
    // Given
    mockVariablesStatus = 'loading';

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    await waitFor(() => expect(mockWaitForReport).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(mockCompleteReport).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: RESULT_CARD })).not.toBeInTheDocument();
  });

  describe('re-running', () => {
    const OUT_OF_DATE = `A newer model version, policyengine.py v. ${V2_CALCULATION_POLICYENGINE_VERSION}, is available`;
    const RERUN_BUTTON = 'Refresh results';
    const RECALCULATE_BUTTON = 'Re-run on the same version';
    const CURRENT_VERSIONS_TEXT = `PolicyEngine.py ${V2_CALCULATION_POLICYENGINE_VERSION}, policyengine-us ${V2_CALCULATION_COUNTRY_PACKAGE_VERSION}`;
    const OLDER_VERSIONS_LINE = `policyengine.py v. ${V2_OLDER_HOUSEHOLD_VERSIONS.policyengine_version} · Calculated Dec. 3, 2026`;
    const RERUN_VERSIONS_LINE = `${RUN_VERSION} · Calculated Dec. 10, 2026`;
    /** How long a followed run's reads take to see a change: they repeat every 3 seconds. */
    const FOLLOW_TIMEOUT = { timeout: 6000 };

    beforeEach(() => {
      modelVariables = summaryModelVariables;
      // Each test's re-run is kept for the session under the saved report.
      forgetReportPageSessions();
    });

    /** Each run read as it is: the re-run's new run succeeded, any other on older versions. */
    function readOutOfDateRuns() {
      mockWaitForReport.mockImplementation(
        async (_countryId: string, _reportId: string, runId: string | null) =>
          runId === V2_HOUSEHOLD_RERUN_ID
            ? rerunHouseholdReportItem('succeeded')
            : outOfDateHouseholdReportItem()
      );
    }

    test("given the owner's report calculated on older versions then it is out of date, and its re-run sends the Summary's variables and shows its progress over the stored results", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      readOutOfDateRuns();
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });
      expect(await screen.findByText(OUT_OF_DATE)).toBeInTheDocument();
      expect(await screen.findByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();

      // When
      await user.click(screen.getByRole('button', { name: RERUN_BUTTON }));

      // Then
      expect(mockRerunReport).toHaveBeenCalledWith(
        'us',
        V2_HOUSEHOLD_REPORT_IDS.REPORT,
        { force: false, variables: SUMMARY_VARIABLES },
        expect.anything()
      );
      expect(
        await screen.findByText(`Recalculating on ${CURRENT_VERSIONS_TEXT}`)
      ).toBeInTheDocument();
      expect(
        screen.getByText('The results below are from the earlier run until the new one finishes.')
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
      expect(screen.getByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();
    });

    test("given the owner's re-run that succeeds then the page shows its new run and saves it as the saved report's current run", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      readOutOfDateRuns();
      mockFetchReport.mockResolvedValue(rerunHouseholdReportItem('succeeded'));
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });

      // When
      await user.click(await screen.findByRole('button', { name: RERUN_BUTTON }));

      // Then
      expect(await screen.findByText(RERUN_VERSIONS_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
      expect(screen.queryByText(OUT_OF_DATE)).not.toBeInTheDocument();
      await waitFor(() =>
        expect(mockUpdateRecord).toHaveBeenCalledWith(SAVED_REPORT_ID, {
          reportRunId: V2_HOUSEHOLD_RERUN_ID,
        })
      );
    }, 10_000);

    test("given a chart across earnings opened before a re-run then the new run's progress counts from when the page switched to it", async () => {
      // Given
      vi.useFakeTimers({ toFake: ['Date'] });
      const openedAt = Date.now();
      mockOwnRecord = savedReportRecord();
      readOutOfDateRuns();
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID, search: '?tab=earnings-variation' });
      expect(
        await screen.findByText(`earnings-variation calculating since ${openedAt}`)
      ).toBeInTheDocument();
      const rerunAt = openedAt + 3 * 60_000;
      vi.setSystemTime(rerunAt);
      mockFetchReport.mockResolvedValue(rerunHouseholdReportItem('succeeded'));

      // When
      await user.click(screen.getByRole('button', { name: RERUN_BUTTON }));

      // Then
      expect(await screen.findByText(RERUN_VERSIONS_LINE, {}, FOLLOW_TIMEOUT)).toBeInTheDocument();
      expect(
        await screen.findByText(`earnings-variation calculating since ${rerunAt}`)
      ).toBeInTheDocument();
    }, 10_000);

    test("given the owner's re-run that is refused then the stored results stay, with the error and Try again", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      readOutOfDateRuns();
      mockRerunReport.mockRejectedValue(
        new V2ApiError(503, 'The simulation service is unavailable.')
      );
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });
      await user.click(await screen.findByRole('button', { name: RERUN_BUTTON }));

      // When
      await user.click(await screen.findByRole('button', { name: /Try again/ }));

      // Then
      expect(screen.getByText('The re-run failed')).toBeInTheDocument();
      expect(
        screen.getByText(
          /The simulation service is unavailable\. The results below are from the earlier run\./
        )
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
      expect(mockRerunReport).toHaveBeenCalledTimes(2);
    });

    test("given someone else's shared report calculated on older versions then it shows no out-of-date notice and no re-run", async () => {
      // Given
      readOutOfDateRuns();

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();
      await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
      expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();
    });

    test("given an admin owner's report on the current versions then it offers a recalculation, sent with force", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      mockIsAdmin = true;
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });

      // When
      await user.click(await screen.findByRole('button', { name: RECALCULATE_BUTTON }));

      // Then
      expect(mockRerunReport).toHaveBeenCalledWith(
        'us',
        V2_HOUSEHOLD_REPORT_IDS.REPORT,
        { force: true, variables: SUMMARY_VARIABLES },
        expect.anything()
      );
    });

    test("given an admin owner's report on the current versions then the recalculation is in the cover", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      mockIsAdmin = true;

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const recalculate = await screen.findByRole('button', { name: RECALCULATE_BUTTON });
      expect(reportCover()).toContainElement(recalculate);
    });

    test('given a reader who sees neither Publish nor the recalculation then the cover has no button', async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('button', { name: RESULT_CARD });
      expect(within(reportCover()).queryByRole('button')).not.toBeInTheDocument();
    });

    test("given an owner who isn't an admin with a report on the current versions then nothing is offered", async () => {
      // Given
      mockOwnRecord = savedReportRecord();

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('button', { name: RESULT_CARD });
      expect(screen.queryByRole('button', { name: RECALCULATE_BUTTON })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();
      expect(screen.queryByText(OUT_OF_DATE)).not.toBeInTheDocument();
    });

    test("given the owner's report whose run failed then Try again runs it again", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      mockWaitForReport.mockRejectedValue(
        new V2HouseholdReportFailedError(
          'The model has no input named eitc_bonus.',
          householdReportItem('failed')
        )
      );
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });

      // When
      await user.click(await screen.findByRole('button', { name: /Try again/ }));

      // Then
      expect(mockRerunReport).toHaveBeenCalledWith(
        'us',
        V2_HOUSEHOLD_REPORT_IDS.REPORT,
        { force: false, variables: SUMMARY_VARIABLES },
        expect.anything()
      );
    });

    test("given the owner's report whose run failed and whose policies are still being read then the page offers nothing yet, since Try again would only reload it", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      let answerPolicy: (policy: typeof reformPolicyItem) => void = () => undefined;
      mockFetchPolicy.mockReturnValue(
        new Promise((resolve) => {
          answerPolicy = resolve;
        })
      );
      const reason = 'The model has no input named eitc_bonus.';
      mockWaitForReport.mockRejectedValue(
        new V2HouseholdReportFailedError(reason, householdReportItem('failed'))
      );
      renderSavedReport({ link: SAVED_REPORT_ID });
      await waitFor(() => expect(mockFetchPolicy).toHaveBeenCalled());
      expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument();
      expect(screen.getByText('Loading report…')).toBeInTheDocument();

      // When
      act(() => answerPolicy(reformPolicyItem));

      // Then
      expect(await screen.findByText(reason)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
    });

    test("given the owner's report whose run failed and whose policy changes a parameter the model no longer has then it names the parameter, and offers no Try again", async () => {
      // Given
      const REMOVED_PARAMETER = 'gov.irs.credits.removed_credit.amount';
      mockOwnRecord = savedReportRecord();
      mockWaitForReport.mockRejectedValue(
        new V2HouseholdReportFailedError(
          'The model has no input named eitc_bonus.',
          householdReportItem('failed')
        )
      );
      mockFetchPolicy.mockResolvedValue({
        ...reformPolicyItem,
        missing_parameters: [REMOVED_PARAMETER],
      });

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(
        await screen.findByText(/This household report cannot be run, because it changes/)
      ).toBeInTheDocument();
      expect(screen.getByText(REMOVED_PARAMETER)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument();
    });

    test("given the owner's report whose run failed and the model's variables could not be loaded then it says both, each with its Try again", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      mockVariablesStatus = 'error';
      mockWaitForReport.mockRejectedValue(
        new V2HouseholdReportFailedError(
          'The model has no input named eitc_bonus.',
          householdReportItem('failed')
        )
      );

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(
        await screen.findByText('The model has no input named eitc_bonus.')
      ).toBeInTheDocument();
      expect(screen.getByText("The model's variables could not be loaded")).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /Try again/ })).toHaveLength(2);
    });

    test("given the owner's saved report with no current run and the model's variables could not be loaded then it says so, and starts no run", async () => {
      // Given
      mockSharedReport.mockReturnValue(sharedReport(null));
      mockOwnRecord = savedReportRecord(null);
      mockVariablesStatus = 'error';

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(
        await screen.findByText("The model's variables could not be loaded")
      ).toBeInTheDocument();
      expect(screen.queryByText('Starting the calculation')).not.toBeInTheDocument();
      expect(mockRerunReport).not.toHaveBeenCalled();
    });

    test("given the owner's saved report with no current run then its first run starts, and shows once it succeeds", async () => {
      // Given
      mockSharedReport.mockReturnValue(sharedReport(null));
      mockOwnRecord = savedReportRecord(null);
      readOutOfDateRuns();
      mockFetchReport.mockResolvedValue(rerunHouseholdReportItem('succeeded'));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByText(RERUN_VERSIONS_LINE)).toBeInTheDocument();
      expect(await screen.findByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
      expect(mockRerunReport).toHaveBeenCalledTimes(1);
      expect(mockRerunReport).toHaveBeenCalledWith(
        'us',
        V2_HOUSEHOLD_REPORT_IDS.REPORT,
        { force: false, variables: SUMMARY_VARIABLES },
        expect.anything()
      );
      await waitFor(
        () =>
          expect(mockUpdateRecord).toHaveBeenCalledWith(SAVED_REPORT_ID, {
            reportRunId: V2_HOUSEHOLD_RERUN_ID,
          }),
        FOLLOW_TIMEOUT
      );
    }, 10_000);

    describe('by itself, when its owner opens it', () => {
      /** How long to wait to see that nothing more is sent or shown. */
      const SETTLE_MS = 150;
      /** The reform policy as API v2 answers it once it has checked its parameters: none missing. */
      const checkedPolicyItem = { ...reformPolicyItem, missing_parameters: [] as string[] };

      async function settle() {
        await act(() => new Promise((resolve) => setTimeout(resolve, SETTLE_MS)));
      }

      beforeEach(() => {
        mockFetchPolicy.mockResolvedValue(checkedPolicyItem);
        readOutOfDateRuns();
      });

      test("given the owner's saved report whose current run is out of date then it runs again with the Summary's variables, under the update card over the stored results", async () => {
        // Given
        mockOwnRecord = savedReportRecord();

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByText(UPDATING_TITLE)).toBeInTheDocument();
        expect(mockRerunReport).toHaveBeenCalledTimes(1);
        expect(mockRerunReport).toHaveBeenCalledWith(
          'us',
          V2_HOUSEHOLD_REPORT_IDS.REPORT,
          { force: false, variables: SUMMARY_VARIABLES },
          expect.anything()
        );
        expect(
          screen.getByText(
            /The results below are from the earlier run until the new one finishes\./
          )
        ).toBeInTheDocument();
        expect(screen.getByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
        expect(screen.getByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();
      });

      test("given the owner's link names a run of the report before a change then the current one runs again, as at the report's own link", async () => {
        // Given
        mockOwnRecord = savedReportRecord();
        readOutOfDateRuns();

        // When: the link page found that the report has no such run
        renderSavedReport({
          link: SAVED_REPORT_ID,
          linkRunReplaced: true,
          search: '?run=0d6f2f0e-6f0b-4c53-9a55-3f1d5e0b7a41',
        });

        // Then
        await waitFor(() =>
          expect(mockRerunReport).toHaveBeenCalledWith(
            'us',
            V2_HOUSEHOLD_REPORT_IDS.REPORT,
            { force: false, variables: SUMMARY_VARIABLES },
            expect.anything()
          )
        );
      });

      test("given the owner's re-run started by itself that succeeds then the page shows its new run and saves it as the saved report's current run", async () => {
        // Given
        mockOwnRecord = savedReportRecord();
        mockFetchReport.mockResolvedValue(rerunHouseholdReportItem('succeeded'));

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(
          await screen.findByText(RERUN_VERSIONS_LINE, {}, FOLLOW_TIMEOUT)
        ).toBeInTheDocument();
        expect(screen.queryByText(UPDATING_TITLE)).not.toBeInTheDocument();
        expect(screen.queryByText(OUT_OF_DATE)).not.toBeInTheDocument();
        await waitFor(() =>
          expect(mockUpdateRecord).toHaveBeenCalledWith(SAVED_REPORT_ID, {
            reportRunId: V2_HOUSEHOLD_RERUN_ID,
          })
        );
        expect(mockRerunReport).toHaveBeenCalledTimes(1);
      }, 10_000);

      test('given the re-run returns the run already shown then nothing changes, and the Re-run button is back', async () => {
        // Given: the simulation service's workers already ran the stored run's versions
        mockOwnRecord = savedReportRecord();
        mockRerunReport.mockResolvedValue(outOfDateHouseholdReportItem());

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        await waitFor(() => expect(mockRerunReport).toHaveBeenCalledTimes(1));
        expect(await screen.findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
        await settle();
        expect(screen.queryByText(UPDATING_TITLE)).not.toBeInTheDocument();
        expect(screen.getByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();
        expect(mockUpdateRecord).not.toHaveBeenCalled();
        expect(mockRerunReport).toHaveBeenCalledTimes(1);
      });

      test('given the re-run is refused then the stored results stay with the failure, and the page opened again in this tab sends no second re-run', async () => {
        // Given
        mockOwnRecord = savedReportRecord();
        mockRerunReport.mockRejectedValue(
          new V2ApiError(503, 'The simulation service is unavailable.')
        );
        renderSavedReport({ link: SAVED_REPORT_ID });
        expect(await screen.findByText('The re-run failed')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: RESULT_CARD })).toBeInTheDocument();

        // When
        cleanup();
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
        await settle();
        expect(mockRerunReport).toHaveBeenCalledTimes(1);
      });

      test("given the owner's out-of-date run that lacks variables the page reads then, under the update card, the older-version notice asks for no re-run", async () => {
        // Given
        mockOwnRecord = savedReportRecord();
        mockCompleteReport.mockRejectedValue(
          new V2HouseholdReportOutOfDateError(outOfDateHouseholdReportItem(), ['eitc'])
        );

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByText(UPDATING_TITLE)).toBeInTheDocument();
        expect(
          screen.getByText(/calculated on an older version of the model, so some of its figures/)
        ).not.toHaveTextContent('Re-run it');
      });

      test("given the owner's out-of-date run that lacks variables the page reads then, before API v2 answers the re-run, the older-version notice asks for no re-run", async () => {
        // Given
        mockOwnRecord = savedReportRecord();
        mockCompleteReport.mockRejectedValue(
          new V2HouseholdReportOutOfDateError(outOfDateHouseholdReportItem(), ['eitc'])
        );
        mockRerunReport.mockReturnValue(new Promise(() => {}));

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        await waitFor(() => expect(mockRerunReport).toHaveBeenCalledTimes(1));
        expect(
          await screen.findByText(
            /calculated on an older version of the model, so some of its figures/
          )
        ).not.toHaveTextContent('Re-run it');
      });

      test("given the model's variables could not be loaded then the owner's out-of-date report shows no out-of-date notice and runs nothing by itself", async () => {
        // Given: a re-run lists the model's variables
        mockOwnRecord = savedReportRecord();
        mockVariablesStatus = 'error';

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();
        await settle();
        expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
        expect(mockRerunReport).not.toHaveBeenCalled();
      });

      test("given the owner's policy not read yet then no out-of-date notice shows and nothing runs by itself until it is, and then the report runs again", async () => {
        // Given
        mockOwnRecord = savedReportRecord();
        let answerPolicyRead: (policy: typeof checkedPolicyItem) => void = () => {};
        mockFetchPolicy.mockReturnValue(
          new Promise((resolve) => {
            answerPolicyRead = resolve;
          })
        );
        renderSavedReport({ link: SAVED_REPORT_ID });
        expect(await screen.findByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();
        await settle();
        expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
        expect(mockRerunReport).not.toHaveBeenCalled();

        // When
        await act(async () => answerPolicyRead(checkedPolicyItem));

        // Then
        expect(await screen.findByText(UPDATING_TITLE)).toBeInTheDocument();
        expect(mockRerunReport).toHaveBeenCalledTimes(1);
      });

      test("given the owner's link names a run then it shows that run out of date, with the Re-run button, and runs nothing by itself", async () => {
        // Given
        mockOwnRecord = savedReportRecord();

        // When
        renderSavedReport({
          link: SAVED_REPORT_ID,
          runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
          search: `?run=${V2_HOUSEHOLD_REPORT_IDS.RUN}`,
        });

        // Then
        expect(await screen.findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
        await settle();
        expect(mockRerunReport).not.toHaveBeenCalled();
      });

      test("given someone else's shared report then it shows no out-of-date notice, and runs nothing by itself", async () => {
        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();
        await settle();
        expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
        expect(mockRerunReport).not.toHaveBeenCalled();
      });

      test('given a report saved only in this browser then it shows out of date, with the Re-run button, and runs nothing by itself', async () => {
        // Given: without accounts, the link is the household report's own ID
        mockIsAccount = false;
        mockOwnRecord = { ...savedReportRecord(), id: 'lfr-household-report' };

        // When
        renderSavedReport({ link: V2_HOUSEHOLD_REPORT_IDS.REPORT });

        // Then
        expect(await screen.findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
        await settle();
        expect(mockRerunReport).not.toHaveBeenCalled();
      });

      test("given the owner's policy sets a parameter the model no longer has then the page names it, with no out-of-date notice, and runs nothing by itself", async () => {
        // Given
        mockOwnRecord = savedReportRecord();
        mockFetchPolicy.mockResolvedValue({
          ...reformPolicyItem,
          missing_parameters: [REMOVED_PARAMETER],
        });

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByRole('alert')).toHaveTextContent(REMOVED_PARAMETER);
        await settle();
        expect(screen.queryByRole('region', { name: ANY_VERSION_NOTICE })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: RERUN_BUTTON })).not.toBeInTheDocument();
        expect(mockRerunReport).not.toHaveBeenCalled();
      });

      test("given the owner's policy whose parameters API v2 could not check then nothing runs by itself, and the Re-run button stays", async () => {
        // Given: the model's catalog is unpublished, so nothing was checked
        mockOwnRecord = savedReportRecord();
        mockFetchPolicy.mockResolvedValue({ ...reformPolicyItem, missing_parameters: null });

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
        await settle();
        expect(mockRerunReport).not.toHaveBeenCalled();
      });
    });

    describe('a saved report whose owner chooses its current run', () => {
      /** What the page asks once a re-run of such a report has succeeded. */
      const NEW_RUN_QUESTION = 'Show the new results on the link?';
      /** The button that makes the run the page shows the one the report's link shows. */
      const SHOW_ON_LINK = 'Show this run on the link';
      /** The link back to the run the report's link shows. */
      const CURRENT_RESULTS_LINK = 'View the current results';
      /** The report's link at the re-run's new run. */
      const NEW_RUN_PATH = `/us/report/${SAVED_REPORT_ID}?run=${V2_HOUSEHOLD_RERUN_ID}`;
      /** How long to wait to see that nothing more is sent or shown. */
      const SETTLE_MS = 150;

      async function settle() {
        await act(() => new Promise((resolve) => setTimeout(resolve, SETTLE_MS)));
      }

      /** The owner's saved report, flagged by API v2 (`owner_chooses_run`). */
      function ownerChoosesRunRecord(): FlagshipReportRecord {
        return { ...savedReportRecord(), ownerChoosesRun: true };
      }

      /**
       * The owner re-runs the out-of-date report, whose new run succeeds, and
       * the page is shown at the new run's own link, where it moved.
       */
      async function rerunToNewRun() {
        mockFetchReport.mockResolvedValue(rerunHouseholdReportItem('succeeded'));
        const user = userEvent.setup();
        const page = renderSavedReport({ link: SAVED_REPORT_ID });
        await user.click(await screen.findByRole('button', { name: RERUN_BUTTON }));
        await waitFor(() => expect(page.navigation.replace).toHaveBeenCalledWith(NEW_RUN_PATH), {
          timeout: 6000,
        });
        page.openAtRun(V2_HOUSEHOLD_RERUN_ID);
        return { user, page };
      }

      beforeEach(() => {
        mockFetchPolicy.mockResolvedValue({ ...reformPolicyItem, missing_parameters: [] });
        readOutOfDateRuns();
        mockOwnRecord = ownerChoosesRunRecord();
      });

      test('given its current run is out of date then the page runs nothing by itself and offers the re-run', async () => {
        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByRole('button', { name: RERUN_BUTTON })).toBeInTheDocument();
        await settle();
        expect(mockRerunReport).not.toHaveBeenCalled();
      });

      test("given the owner's re-run succeeds then the page moves to the new run's own link, saves nothing, and asks whether to show the new results on the link", async () => {
        // When
        await rerunToNewRun();

        // Then
        expect(await screen.findByText(NEW_RUN_QUESTION)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: CURRENT_RESULTS_LINK })).toBeInTheDocument();
        expect(screen.getByText(RERUN_VERSIONS_LINE)).toBeInTheDocument();
        expect(mockUpdateRecord).not.toHaveBeenCalled();
      }, 10_000);

      test("given the new-run question then Yes saves the new run as the saved report's current run", async () => {
        // Given
        const { user } = await rerunToNewRun();

        // When
        await user.click(await screen.findByRole('button', { name: 'Yes' }));

        // Then
        await waitFor(() =>
          expect(mockUpdateRecord).toHaveBeenCalledWith(SAVED_REPORT_ID, {
            reportRunId: V2_HOUSEHOLD_RERUN_ID,
          })
        );
      }, 10_000);

      test('given the new-run question then Not now saves nothing and offers the button that shows the run on the link', async () => {
        // Given
        const { user } = await rerunToNewRun();

        // When
        await user.click(await screen.findByRole('button', { name: 'Not now' }));

        // Then
        expect(screen.queryByText(NEW_RUN_QUESTION)).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: SHOW_ON_LINK })).toBeInTheDocument();
        expect(mockUpdateRecord).not.toHaveBeenCalled();
      }, 10_000);

      test("given the owner opens another run that succeeded then Show this run on the link saves it as the saved report's current run", async () => {
        // Given
        const user = userEvent.setup();
        renderSavedReport({
          link: SAVED_REPORT_ID,
          runId: V2_HOUSEHOLD_RERUN_ID,
          search: `?run=${V2_HOUSEHOLD_RERUN_ID}`,
        });

        // When
        await user.click(await screen.findByRole('button', { name: SHOW_ON_LINK }));

        // Then
        await waitFor(() =>
          expect(mockUpdateRecord).toHaveBeenCalledWith(SAVED_REPORT_ID, {
            reportRunId: V2_HOUSEHOLD_RERUN_ID,
          })
        );
      });

      test('given a standard saved report opened at another run then the page offers no button that shows the run on the link', async () => {
        // Given
        mockOwnRecord = savedReportRecord();

        // When
        renderSavedReport({
          link: SAVED_REPORT_ID,
          runId: V2_HOUSEHOLD_RERUN_ID,
          search: `?run=${V2_HOUSEHOLD_RERUN_ID}`,
        });

        // Then
        expect(await screen.findByRole('link', { name: CURRENT_RESULTS_LINK })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: SHOW_ON_LINK })).not.toBeInTheDocument();
      });
    });
  });

  describe('archiving', () => {
    /** The saved report as anyone holding its link reads it, archived by its owner. */
    const archivedSharedReport = (reportRunId: string | null = V2_HOUSEHOLD_REPORT_IDS.RUN) => {
      const shared = sharedReport(reportRunId);
      return {
        ...shared,
        data: { ...shared.data, record: { ...shared.data.record, archived: true } },
      };
    };

    test('given its owner opens a report that is not archived then Archive asks first and archives it, and nothing says it is archived yet', async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });
      await screen.findByRole('button', { name: RESULT_CARD });
      expect(screen.queryByText(ARCHIVE_TEXT.OWNER_NOTICE)).not.toBeInTheDocument();

      // When
      await user.click(screen.getByRole('button', { name: 'Archive' }));
      await answerArchiveQuestion(user, 'Archive');

      // Then
      await waitFor(() =>
        expect(mockUpdateRecord).toHaveBeenCalledWith(SAVED_REPORT_ID, { archived: true })
      );
    });

    test('given its owner opens an archived report then it says only that they archived it, with no way to bring it back', async () => {
      // Given
      mockOwnRecord = { ...savedReportRecord(), archived: true };
      mockSharedReport.mockReturnValue(archivedSharedReport());

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByText(ARCHIVE_TEXT.OWNER_NOTICE)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Bring back' })).not.toBeInTheDocument();
      expect(screen.queryByText(ARCHIVE_TEXT.READER_NOTICE)).not.toBeInTheDocument();
    });

    test('given another reader opens an archived report then it says its owner archived it, with no button', async () => {
      // Given
      mockSharedReport.mockReturnValue(archivedSharedReport());

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('button', { name: RESULT_CARD });
      expect(screen.getByText(ARCHIVE_TEXT.READER_NOTICE)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Bring back' })).not.toBeInTheDocument();
    });

    test("given the reader's own saved report could not be read then an archived report says nothing about who archived it, as the reader may be its owner", async () => {
      // Given
      mockOwnRecordFailed = true;
      mockSharedReport.mockReturnValue(archivedSharedReport());

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('button', { name: RESULT_CARD });
      expect(screen.queryByText(ARCHIVE_TEXT.READER_NOTICE)).not.toBeInTheDocument();
      expect(screen.queryByText(ARCHIVE_TEXT.OWNER_NOTICE)).not.toBeInTheDocument();
    });

    test('given an archived report that has not been calculated then the notice shows', async () => {
      // Given
      mockSharedReport.mockReturnValue(archivedSharedReport(null));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByText('Not calculated yet')).toBeInTheDocument();
      expect(screen.getByText(ARCHIVE_TEXT.READER_NOTICE)).toBeInTheDocument();
    });

    test('given an archived report whose run failed then the notice shows', async () => {
      // Given
      const reason = 'The model has no input named eitc_bonus.';
      mockSharedReport.mockReturnValue(archivedSharedReport());
      mockWaitForReport.mockRejectedValue(new V2HouseholdReportFailedError(reason));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByText(reason)).toBeInTheDocument();
      expect(screen.getByText(ARCHIVE_TEXT.READER_NOTICE)).toBeInTheDocument();
    });

    test('given its owner archives, answering the question, and the save fails then the page says so, and still offers Archive', async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      mockUpdateRecord.mockRejectedValue(new Error('Unavailable'));
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });
      await screen.findByRole('button', { name: RESULT_CARD });

      // When
      await user.click(screen.getByRole('button', { name: 'Archive' }));
      await answerArchiveQuestion(user, 'Archive');

      // Then: the question has closed, so this "Archive" is the page's own
      expect(await screen.findByText(ARCHIVE_TEXT.ARCHIVE_FAILED)).toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Archive' })).toBeEnabled();
    });
  });

  describe('page tabs', () => {
    /** The `?tab=` value of the Run history tab. */
    const RUN_HISTORY_TAB = 'runs';
    /** The `?tab=` value of the Python tab. */
    const PYTHON_TAB = 'python';
    /** The SPM calculation's runtime versions a full receipt records (synthetic). */
    const SPM_RUNTIME_VERSIONS = { CORE: '3.23.0', SPM_CALCULATOR: '0.4.0' } as const;
    const SHOWN_RUN_ENTRY = `December 3, 2026 · Complete · PolicyEngine.py ${V2_CALCULATION_POLICYENGINE_VERSION}, policyengine-us ${V2_CALCULATION_COUNTRY_PACKAGE_VERSION} · Shown · Current`;
    const OTHER_RUN_ENTRY = `December 10, 2026 · Complete · PolicyEngine.py ${V2_CALCULATION_POLICYENGINE_VERSION}, policyengine-us ${V2_CALCULATION_COUNTRY_PACKAGE_VERSION} · View`;

    /** The tabs of a report whose results are read. */
    const OUTPUT_TABS = [
      'Overview',
      'Net income',
      'Varying earnings',
      'Marginal tax rates',
      'Python',
    ];

    const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

    /** The Run history tab's table, once it shows. */
    const findHistoryTable = () => screen.findByRole('table', { name: 'Run history' });
    /** The rows of a table under its column names. */
    const bodyRows = (table: HTMLElement) => within(table).getAllByRole('row').slice(1);
    /** Each row's cells' text, its name first. */
    const rowTexts = (table: HTMLElement) =>
      bodyRows(table).map((row) =>
        Array.from(row.querySelectorAll('th, td')).map((cell) => cell.textContent)
      );
    const SHOWN_RUN_KEY = `December 3, 2026 · policyengine.py v. ${V2_CALCULATION_POLICYENGINE_VERSION}`;
    const OTHER_RUN_KEY = `December 10, 2026 · policyengine.py v. ${V2_CALCULATION_POLICYENGINE_VERSION}`;

    /** The re-run's report, in which the reform leaves the household `netIncome` a year. */
    function rerunWithNetIncome(netIncome: number): V2HouseholdReportItem {
      const item = rerunHouseholdReportItem('succeeded');
      const reformHousehold = US_SINGLE_PARENT_REFORM_SITUATION;
      return {
        ...item,
        result: {
          ...item.result!,
          reform: calculationOutput({
            household: {
              ...reformHousehold,
              households: {
                'household-1': {
                  ...reformHousehold.households['household-1'],
                  household_net_income: { [V2_CODEC_YEAR]: netIncome },
                },
              },
            } as never,
          }),
        },
      };
    }

    /** The report's runs, newest first: a later run, then the one the saved report shows. */
    function listTwoRuns() {
      mockListRuns.mockResolvedValue({
        report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
        kind: 'household',
        items: [rerunHouseholdReportItem('succeeded').run, householdReportItem().run],
        current_versions: householdReportItem().current_versions,
      });
    }

    test('given a report with more than one run then its last tab is Run history, and opening it adds it to the address', async () => {
      // Given
      listTwoRuns();
      const user = userEvent.setup();
      const { navigation } = renderSavedReport({ link: SAVED_REPORT_ID });
      expect(await screen.findByRole('tab', { name: 'Overview' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.getByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
      expect(tabNames()).toEqual([...OUTPUT_TABS, 'Run history']);

      // When
      await user.click(screen.getByRole('tab', { name: 'Run history' }));

      // Then
      expect(navigation.push).toHaveBeenCalledWith(
        `/us/report/${SAVED_REPORT_ID}?tab=${RUN_HISTORY_TAB}`
      );
    });

    test("given the Run history tab's address then it lists the runs, marking the shown and current one, and links another by ?run= to its Overview", async () => {
      // Given
      listTwoRuns();

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });

      // Then
      const history = await findHistoryTable();
      expect(
        bodyRows(history).map((row) => within(row).getAllByRole('cell')[0].textContent)
      ).toEqual([OTHER_RUN_ENTRY, SHOWN_RUN_ENTRY]);
      expect(
        within(history)
          .getAllByRole('link')
          .map((link) => link.getAttribute('href'))
      ).toEqual([`/us/report/${SAVED_REPORT_ID}?run=${V2_HOUSEHOLD_RERUN_ID}`]);
      expect(screen.getByRole('tab', { name: 'Run history' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.queryByRole('button', { name: RESULT_CARD })).not.toBeInTheDocument();
    });

    test("given the Run history tab of a household report then each succeeded run's row gives its net income change in the Overview's words under Household impact", async () => {
      // Given: the shown run's reform leaves the household $13,500, the re-run's $14,000
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });

      // Then
      const history = await findHistoryTable();
      expect(
        within(history)
          .getAllByRole('columnheader')
          .map((heading) => heading.textContent)
      ).toEqual(['Run', 'Household impact', 'Compare versions']);
      await waitFor(() =>
        expect(rowTexts(history).map((cells) => cells[1])).toEqual([
          '$2,000 annual net income gain',
          '$1,500 annual net income gain',
        ])
      );
      expect(mockFetchHouseholdRun).toHaveBeenCalledTimes(1);
      expect(mockFetchHouseholdRun.mock.calls[0][2]).toMatchObject({
        runId: V2_HOUSEHOLD_RERUN_ID,
      });
    });

    test('given two household runs checked then the Net income and What changes cards compare the oldest and newest checked runs', async () => {
      // Given
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });
      const history = await findHistoryTable();
      await waitFor(() =>
        expect(
          within(history)
            .getAllByRole('checkbox')
            .every((box) => !box.hasAttribute('disabled'))
        ).toBe(true)
      );

      // When
      for (const box of within(history).getAllByRole('checkbox')) {
        await user.click(box);
      }

      // Then
      expect(screen.getByRole('heading', { name: 'Comparing 2 versions' })).toBeInTheDocument();
      const netIncome = within(screen.getByRole('region', { name: 'Net income' })).getByRole(
        'table'
      );
      expect(
        within(netIncome)
          .getAllByRole('columnheader')
          .slice(1)
          .map((heading) => heading.textContent)
      ).toEqual([SHOWN_RUN_KEY, OTHER_RUN_KEY, 'Difference']);
      expect(rowTexts(netIncome)).toEqual([
        ['Current law', '$12,000', '$12,000', 'No change'],
        ['Reform', '$13,500', '$14,000', '+$500'],
        ['Change', '+$1,500', '+$2,000', '+$500'],
      ]);
      const changes = within(screen.getByRole('region', { name: 'What changes' })).getByRole(
        'table'
      );
      expect(rowTexts(changes).at(-1)).toEqual(['Net income', '+$1,500', '+$2,000', '+$500']);
      expect(mockWaitForReport).toHaveBeenCalledTimes(1);
    });

    test("given the shown run's results can't be completed then its Run history row says Unavailable, with its box disabled", async () => {
      // Given
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));
      mockCompleteReport.mockRejectedValue(new Error('The calculation could not be reached.'));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });

      // Then
      const history = await findHistoryTable();
      await waitFor(() =>
        expect(rowTexts(history).map((cells) => cells[1])).toEqual([
          '$2,000 annual net income gain',
          'Unavailable',
        ])
      );
      expect(within(history).getAllByRole('checkbox')[1]).toBeDisabled();
    });

    test("given the report's saved household can't be read then each run's Run history row says Unavailable", async () => {
      // Given
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));
      mockFetchStoredHousehold.mockRejectedValue(new Error('The household could not be read.'));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });

      // Then
      const history = await findHistoryTable();
      await waitFor(() =>
        expect(rowTexts(history).map((cells) => cells[1])).toEqual(['Unavailable', 'Unavailable'])
      );
    });

    test('given the page calculated a variable the shown run lacked then the comparison reads that run as it was stored, as it reads the others', async () => {
      // Given: the page's completion adds local income tax to the shown run's reform side
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));
      mockCompleteReport.mockImplementation(async (report: V2HouseholdReportItem) => {
        const taxUnits = Object.fromEntries(
          Object.entries(US_SINGLE_PARENT_REFORM_SITUATION.tax_units).map(([name, unit]) => [
            name,
            { ...unit, local_income_tax: { [V2_CODEC_YEAR]: 100 } },
          ])
        );
        return {
          ...report,
          result: {
            ...report.result!,
            reform: calculationOutput({
              household: { ...US_SINGLE_PARENT_REFORM_SITUATION, tax_units: taxUnits } as never,
            }),
          },
        };
      });
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });
      const history = await findHistoryTable();
      await waitFor(() =>
        expect(
          within(history)
            .getAllByRole('checkbox')
            .every((box) => !box.hasAttribute('disabled'))
        ).toBe(true)
      );

      // When
      for (const box of within(history).getAllByRole('checkbox')) {
        await user.click(box);
      }

      // Then: neither run's stored result holds local income tax
      const changes = within(screen.getByRole('region', { name: 'What changes' })).getByRole(
        'table'
      );
      expect(rowTexts(changes).map(([name]) => name)).not.toContain('Local income tax');
    });

    test('given a household run read once then a failed re-read of it keeps its figure', async () => {
      // Given
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));
      const { queryClient } = renderSavedReport({
        link: SAVED_REPORT_ID,
        search: `?tab=${RUN_HISTORY_TAB}`,
      });
      const history = await findHistoryTable();
      await waitFor(() => expect(rowTexts(history)[0][1]).toBe('$2,000 annual net income gain'));

      // When
      mockFetchHouseholdRun.mockRejectedValue(new Error('The report could not be reached.'));
      await act(() => queryClient.refetchQueries({ queryKey: ['v2-household-report-run'] }));
      // react-query tells the page of the failure after the refetch settles.
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

      // Then
      const runReads = queryClient
        .getQueryCache()
        .findAll({ queryKey: ['v2-household-report-run'] });
      expect(runReads.map((read) => read.state.status)).toEqual(['error']);
      expect(rowTexts(history)[0][1]).toBe('$2,000 annual net income gain');
      expect(within(history).getAllByRole('checkbox')[0]).not.toBeDisabled();
    });

    test('given a household run read once then returning to the browser tab a minute later reads it no more', async () => {
      // Given
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });
      const history = await findHistoryTable();
      await waitFor(() => expect(rowTexts(history)[0][1]).toBe('$2,000 annual net income gain'));

      // When
      await returnToWindowLater(A_MINUTE_LATER_MS);

      // Then: a succeeded run's result doesn't change
      expect(mockFetchHouseholdRun).toHaveBeenCalledTimes(1);
    });

    test("given the shown run's stored result lacks a row's amounts then the comparison gives that run a dash there, not a difference", async () => {
      // Given: the shown run, calculated on an older model, has no Earned Income Tax Credit
      const withoutEitc = (side: V2HouseholdCalculationOutput) => {
        const taxUnits = side.household.tax_units as Record<string, Record<string, unknown>>;
        return {
          ...side,
          household: {
            ...side.household,
            tax_units: Object.fromEntries(
              Object.entries(taxUnits).map(([name, { eitc: _eitc, ...unit }]) => [name, unit])
            ),
          },
        } as V2HouseholdCalculationOutput;
      };
      const shown = householdReportItem();
      const calculated = householdResultRowVariables('us').filter((name) => name !== 'eitc');
      mockWaitForReport.mockResolvedValue({
        ...shown,
        result: {
          baseline: withoutEitc(shown.result!.baseline as V2HouseholdCalculationOutput),
          reform: withoutEitc(shown.result!.reform as V2HouseholdCalculationOutput),
        },
        calculated_variables: { baseline: calculated, reform: calculated },
      });
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });
      const history = await findHistoryTable();
      await waitFor(() =>
        expect(
          within(history)
            .getAllByRole('checkbox')
            .every((box) => !box.hasAttribute('disabled'))
        ).toBe(true)
      );

      // When
      for (const box of within(history).getAllByRole('checkbox')) {
        await user.click(box);
      }

      // Then: the oldest column is the shown run's
      const changes = within(screen.getByRole('region', { name: 'What changes' })).getByRole(
        'table'
      );
      const eitcRow = rowTexts(changes).find(([name]) => name === 'Earned Income Tax Credit');
      expect(eitcRow).toEqual([
        'Earned Income Tax Credit',
        '—',
        expect.stringMatching(/^\+\$/),
        '—',
      ]);
    });

    test('given the oldest checked run changes a row the newest does not then "Other" stays the last row before Net income', async () => {
      // Given: the shown, older run's reform also sets local income tax; the newer run's doesn't
      const shown = householdReportItem();
      const taxUnits = Object.fromEntries(
        Object.entries(US_SINGLE_PARENT_REFORM_SITUATION.tax_units).map(([name, unit]) => [
          name,
          { ...unit, local_income_tax: { [V2_CODEC_YEAR]: 100 } },
        ])
      );
      mockWaitForReport.mockResolvedValue({
        ...shown,
        result: {
          ...shown.result!,
          reform: calculationOutput({
            household: { ...US_SINGLE_PARENT_REFORM_SITUATION, tax_units: taxUnits } as never,
          }),
        },
      });
      listTwoRuns();
      mockFetchHouseholdRun.mockResolvedValue(rerunWithNetIncome(14000));
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${RUN_HISTORY_TAB}` });
      const history = await findHistoryTable();
      await waitFor(() =>
        expect(
          within(history)
            .getAllByRole('checkbox')
            .every((box) => !box.hasAttribute('disabled'))
        ).toBe(true)
      );

      // When
      for (const box of within(history).getAllByRole('checkbox')) {
        await user.click(box);
      }

      // Then
      const changes = within(screen.getByRole('region', { name: 'What changes' })).getByRole(
        'table'
      );
      const names = rowTexts(changes).map(([name]) => name);
      expect(names).toContain('Local income tax');
      expect(names.slice(-2)).toEqual(['Other', 'Net income']);
    });

    test('given an address naming an economy report’s Breakdowns tab then the Overview opens, with no such tab', async () => {
      // Given
      listTwoRuns();

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: '?tab=breakdowns' });

      // Then
      expect(await screen.findByRole('tab', { name: 'Overview' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.queryByRole('tab', { name: 'Breakdowns' })).not.toBeInTheDocument();
    });

    test('given the Run history tab then going back to Overview shows the results again', async () => {
      // Given
      listTwoRuns();
      const { openAt } = renderSavedReport({
        link: SAVED_REPORT_ID,
        search: `?tab=${RUN_HISTORY_TAB}`,
      });
      await findHistoryTable();

      // When
      openAt('');

      // Then
      expect(await screen.findByRole('button', { name: RESULT_CARD })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
    });

    test("given a report with one run then its outputs are the page's tabs", async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('button', { name: RESULT_CARD });
      expect(screen.getAllByRole('tablist')).toHaveLength(1);
      expect(tabNames()).toEqual(OUTPUT_TABS);
    });

    test('given Explore net income then the Net income tab opens and is in the address', async () => {
      // Given
      const user = userEvent.setup();
      const { navigation, openAt } = renderSavedReport({ link: SAVED_REPORT_ID });

      // When
      await user.click(await screen.findByRole('button', { name: RESULT_CARD }));

      // Then
      const netIncomeSearch = `?tab=${NET_INCOME_TAB}`;
      expect(navigation.push).toHaveBeenCalledWith(
        `/us/report/${SAVED_REPORT_ID}${netIncomeSearch}`
      );
      openAt(netIncomeSearch);
      expect(screen.getByRole('tab', { name: 'Net income' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.getByLabelText('Breakdown')).toBeVisible();
    });

    test("given both charts across earnings opened then trying one's calculation again counts the other's progress from then too", async () => {
      // Given
      vi.useFakeTimers({ toFake: ['Date'] });
      const openedAt = Date.now();
      const user = userEvent.setup();
      const { openAt } = renderSavedReport({
        link: SAVED_REPORT_ID,
        search: '?tab=earnings-variation',
      });
      await screen.findByText(`earnings-variation calculating since ${openedAt}`);
      openAt('?tab=marginal-tax-rates');
      const triedAgainAt = openedAt + 60_000;
      vi.setSystemTime(triedAgainAt);

      // When
      await user.click(
        await screen.findByRole('button', {
          name: `marginal-tax-rates calculating since ${openedAt}`,
        })
      );

      // Then
      expect(
        screen.getByText(`marginal-tax-rates calculating since ${triedAgainAt}`)
      ).toBeInTheDocument();
      expect(
        screen.getByText(`earnings-variation calculating since ${triedAgainAt}`)
      ).toBeInTheDocument();
    });

    test('given an output tab opened then one event names it, and the Overview sends nothing', async () => {
      // Given
      const listener = vi.fn();
      onTestFinished(subscribeToEvents(listener));
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });

      // When
      await user.click(await screen.findByRole('tab', { name: 'Varying earnings' }));
      await user.click(screen.getByRole('tab', { name: 'Overview' }));

      // Then
      const outputsViewed = listener.mock.calls.filter(
        ([, eventName]) => eventName === 'household_output_viewed'
      );
      expect(outputsViewed.map(([, , parameters]) => parameters)).toEqual([
        { country_id: 'us', tab: 'varying_earnings' },
      ]);
    });

    test("given a run still calculating at the Net income tab's address then its progress shows, and the tab opens once it has succeeded", async () => {
      // Given
      let finishRun: (report: V2HouseholdReportItem) => void = () => {};
      mockWaitForReport.mockReturnValue(
        new Promise((resolve) => {
          finishRun = resolve;
        })
      );
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${NET_INCOME_TAB}` });
      expect(await screen.findByText('Calculating this household report')).toBeVisible();

      // When
      await act(async () => finishRun(householdReportItem()));

      // Then
      expect(await screen.findByLabelText('Breakdown')).toBeVisible();
      expect(screen.queryByText('Calculating this household report')).not.toBeInTheDocument();
    });

    test('given the household still being read then the page has no tabs', async () => {
      // Given
      mockFetchStoredHousehold.mockReturnValue(new Promise(() => undefined));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await waitFor(() => expect(mockFetchStoredHousehold).toHaveBeenCalled());
      expect(
        screen.getByRole('heading', { level: 1, name: SAVED_REPORT_NAME })
      ).toBeInTheDocument();
      expect(screen.queryByRole('tablist', { name: 'Report sections' })).not.toBeInTheDocument();
    });

    /**
     * The report with each side's SPM settings and receipt as the
     * simulation service records them: settings naming the forecast's hash,
     * and a receipt with every runtime version, which its code pins.
     */
    function reportWithFullSpmRecords() {
      const report = householdReportItem();
      const full = (output: V2HouseholdCalculationOutput): V2HouseholdCalculationOutput => ({
        ...output,
        spm_config: {
          ...V2_SPM_CONFIG,
          forecast_content_sha256: V2_SPM_PROVENANCE.forecast_sha256,
        } as V2HouseholdCalculationOutput['spm_config'],
        spm_provenance: {
          ...V2_SPM_PROVENANCE,
          runtime_versions: {
            ...V2_SPM_PROVENANCE.runtime_versions,
            'policyengine-core': SPM_RUNTIME_VERSIONS.CORE,
            'spm-calculator': SPM_RUNTIME_VERSIONS.SPM_CALCULATOR,
          },
        } as unknown as V2HouseholdCalculationOutput['spm_provenance'],
      });
      return {
        ...report,
        result: { baseline: full(report.result!.baseline), reform: full(report.result!.reform!) },
      };
    }

    test("given the Python tab's address then each side's block calculates the household with .py, the reform with its policy", async () => {
      // Given
      mockWaitForReport.mockResolvedValue(reportWithFullSpmRecords());

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${PYTHON_TAB}` });

      // Then
      const reform = await screen.findByRole('region', { name: 'Reform simulation' });
      await waitFor(() =>
        expect(reform).toHaveTextContent('reform={**reform_policy, **reform_dynamic},')
      );
      expect(reform).toHaveTextContent('result = pe.us.calculate_household(');
      expect(reform).toHaveTextContent(CTC_AMOUNT);
      expect(reform).toHaveTextContent(
        `"policyengine[us]==${V2_CALCULATION_POLICYENGINE_VERSION}" "policyengine-us==${V2_CALCULATION_COUNTRY_PACKAGE_VERSION}" "policyengine-core==${SPM_RUNTIME_VERSIONS.CORE}" "spm-calculator==${SPM_RUNTIME_VERSIONS.SPM_CALCULATOR}"`
      );
      const baseline = screen.getByRole('region', { name: 'Baseline simulation' });
      expect(baseline).toHaveTextContent('result = pe.us.calculate_household(');
      expect(baseline).not.toHaveTextContent('reform=');
      expect(screen.getByRole('tab', { name: 'Python' })).toHaveAttribute('aria-selected', 'true');
    });

    test('given the Python tab then its heading is Python, with no other heading or sentence above the blocks', async () => {
      // Given
      mockWaitForReport.mockResolvedValue(reportWithFullSpmRecords());

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${PYTHON_TAB}` });

      // Then
      const panel = await screen.findByRole('tabpanel', { name: 'Python' });
      await within(panel).findByRole('region', { name: 'Baseline simulation' });
      expect(
        within(panel)
          .getAllByRole('heading', { level: 2 })
          .map((heading) => heading.textContent)
      ).toEqual(['Python']);
      expect(within(panel).queryByText(/separate, fresh Python notebook/)).not.toBeInTheDocument();
    });

    test('given the pandas DataFrame switch turned on then each block ends with a DataFrame of its results', async () => {
      // Given
      const user = userEvent.setup();
      mockWaitForReport.mockResolvedValue(reportWithFullSpmRecords());
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${PYTHON_TAB}` });
      const baseline = await screen.findByRole('region', { name: 'Baseline simulation' });
      const reform = screen.getByRole('region', { name: 'Reform simulation' });
      await waitFor(() => expect(reform).toHaveTextContent('calculate_household('));
      expect(baseline).not.toHaveTextContent('pd.DataFrame(');

      // When
      await user.click(screen.getByRole('switch', { name: 'Include a pandas DataFrame' }));

      // Then
      expect(baseline).toHaveTextContent('df = pd.DataFrame(');
      expect(reform).toHaveTextContent('df = pd.DataFrame(');
    });

    test('given a stored household that lists its dependent first then the code lists its people in that order, as the calculation took them', async () => {
      // Given
      mockWaitForReport.mockResolvedValue(reportWithFullSpmRecords());
      const document = US_SINGLE_PARENT_V2_BODY.household_data;
      mockFetchStoredHousehold.mockResolvedValue(
        storedV2Household('us', { ...document, people: [...document.people].reverse() })
      );

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${PYTHON_TAB}` });

      // Then
      const baseline = await screen.findByRole('region', { name: 'Baseline simulation' });
      await waitFor(() => expect(baseline).toHaveTextContent('pe.us.calculate_household('));
      const code = baseline.textContent ?? '';
      const dependentRow = code.search(/#\s+your first dependent/);
      const youRow = code.search(/#\s+you\s+"age"/);
      expect(dependentRow).toBeGreaterThan(-1);
      expect(youRow).toBeGreaterThan(dependentRow);
    });

    test("given the report's policies and dynamics fail to load then the tab says so, and Try again reads them again", async () => {
      // Given
      const user = userEvent.setup();
      const report = reportWithFullSpmRecords();
      mockWaitForReport.mockResolvedValue({
        ...report,
        reform_simulation: { ...report.reform_simulation!, dynamic_id: V2_DYNAMIC_ID },
      });
      mockFetchDynamic.mockRejectedValue(new Error('The dynamic could not be read.'));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, search: `?tab=${PYTHON_TAB}` });

      // Then
      const panel = await screen.findByRole('tabpanel', { name: 'Python' });
      expect(
        await within(panel).findByText("Could not load the report's policies and dynamics")
      ).toBeInTheDocument();
      const readsBefore = mockFetchDynamic.mock.calls.length;
      mockFetchDynamic.mockResolvedValue(v2DynamicItem());
      await user.click(within(panel).getByRole('button', { name: 'Try again' }));
      const reform = within(panel).getByRole('region', { name: 'Reform simulation' });
      await waitFor(() =>
        expect(reform).toHaveTextContent('reform={**reform_policy, **reform_dynamic},')
      );
      expect(mockFetchDynamic.mock.calls.length).toBeGreaterThan(readsBefore);
      expect(
        within(panel).queryByText("Could not load the report's policies and dynamics")
      ).not.toBeInTheDocument();
    });
  });

  describe('cover', () => {
    test('given a calculated household report then its cover names the household, its year, the .py version and the day', async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('button', { name: RESULT_CARD });
      expect(reportCover()).toHaveTextContent(
        `${HOUSEHOLD_SUMMARY} · ${RUN_VERSION} · Calculated Dec. 3, 2026`
      );
    });

    test('given a calculating household report then its cover names the household, with no day', async () => {
      // Given
      mockWaitForReport.mockReturnValue(new Promise(() => {}));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID, linkPageRead: householdReportItem('running') });

      // Then
      const progress = await screen.findByText('Calculating this household report');
      await waitFor(() =>
        expect(reportCover()).toHaveTextContent(`${HOUSEHOLD_SUMMARY} · ${RUN_VERSION}`)
      );
      expect(reportCover()).not.toHaveTextContent('Calculated');
      expect(comesAfter(progress, reportCover())).toBe(true);
      // Without a notice, their container takes no room above the progress.
      const notices = reportCover().nextElementSibling;
      expect(notices).toBeEmptyDOMElement();
      expect(notices).toHaveClass('tw:empty:hidden');
    });

    test('given a report compared with a saved reform then its cover names that reform while it calculates', async () => {
      // Given
      compareWithSavedReform(BASELINE_REFORM_NAME);
      mockWaitForReport.mockReturnValue(new Promise(() => {}));
      const running = householdReportItem('running');

      // When
      renderSavedReport({
        link: SAVED_REPORT_ID,
        linkPageRead: {
          ...running,
          baseline_simulation: { ...running.baseline_simulation!, policy_id: BASELINE_POLICY_ID },
        },
      });

      // Then
      expect(await screen.findByText('Calculating this household report')).toBeInTheDocument();
      expect(
        within(reportCover()).getByText(`Compared with ${BASELINE_REFORM_NAME}`)
      ).toBeInTheDocument();
    });

    test('given a failed household report then its cover shows above the reason', async () => {
      // Given
      const reason = 'The model has no input named eitc_bonus.';
      mockWaitForReport.mockRejectedValue(
        new V2HouseholdReportFailedError(reason, householdReportItem('failed'))
      );

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const shownReason = await screen.findByText(reason);
      await waitFor(() =>
        expect(reportCover()).toHaveTextContent(`${HOUSEHOLD_SUMMARY} · ${RUN_VERSION}`)
      );
      expect(reportCover()).not.toHaveTextContent('Calculated');
      expect(comesAfter(shownReason, reportCover())).toBe(true);
    });

    test('given a report compared with a saved reform then its cover and its policy table name that reform', async () => {
      // Given
      compareWithSavedReform(BASELINE_REFORM_NAME);

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await policyColumnHeadings()).toEqual([
        'Change',
        'Current law',
        BASELINE_REFORM_NAME,
        'After',
        'Start',
        'End',
      ]);
      expect(
        within(reportCover()).getByText(`Compared with ${BASELINE_REFORM_NAME}`)
      ).toBeInTheDocument();
    });

    test('given a report compared with a reform its reader archived then its cover says so, and its policy table only names it', async () => {
      // Given
      compareWithSavedReform('Plan B');
      mockOwnRecord = {
        ...savedReportRecord(),
        baselineReformId: saveComparedReform({ archived: true }),
      };

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByText('Compared with Plan B (archived)')).toBeInTheDocument();
      expect(await policyColumnHeadings()).toContain('Plan B');
    });

    test('given a report on one policy other than current law then its cover compares it with nothing', async () => {
      // Given
      compareWithSavedReform(BASELINE_REFORM_NAME);
      const onePolicy = householdReportItem('succeeded', { reform: false });
      mockWaitForReport.mockResolvedValue({
        ...onePolicy,
        baseline_simulation: { ...onePolicy.baseline_simulation!, policy_id: BASELINE_POLICY_ID },
      });

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await policyColumnHeadings()).toEqual([
        'Change',
        'Current law',
        BASELINE_REFORM_NAME,
        'Start',
        'End',
      ]);
      expect(reportCover()).not.toHaveTextContent('Compared with');
    });

    test('given a baseline policy that could not be read then the cover says so', async () => {
      // Given
      compareWithSavedReform(null);
      mockFetchPolicy.mockRejectedValue(new V2ApiError(503, 'API v2 is unavailable.'));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(
        await screen.findByText('Compared with a baseline policy that could not be loaded')
      ).toBeInTheDocument();
    });

    test('given a baseline policy that could not be read, of a reform archived since, then the cover says only that it could not be loaded', async () => {
      // Given: only the archived reform's ID says what the report is compared with
      compareWithSavedReform(null);
      mockOwnRecord = {
        ...savedReportRecord(),
        baselineReformId: saveComparedReform({ archived: true }),
      };
      mockFetchPolicy.mockRejectedValue(new V2ApiError(503, 'API v2 is unavailable.'));

      // When
      const { queryClient } = renderSavedReport({ link: SAVED_REPORT_ID });
      await screen.findByText(/^Compared with a baseline policy that could not be loaded/);
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));

      // Then
      expect(reportCover()).not.toHaveTextContent('archived');
    });
  });

  describe('Overview', () => {
    test('given a report of current law alone then it has no Policy changes card, and one figure', async () => {
      // Given
      mockWaitForReport.mockResolvedValue(householdReportItem('succeeded', { reform: false }));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const result = await screen.findByRole('button', { name: RESULT_CARD });
      expect(within(result).getByText('Annual net income')).toBeInTheDocument();
      expect(within(result).getAllByText(/^\$/)).toHaveLength(1);
      expect(screen.queryByRole('region', { name: 'Policy changes' })).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'What changes' })).not.toBeInTheDocument();
    });

    test('given a calculated report then Household inputs is one table', async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const inputs = await screen.findByRole('region', { name: 'Household inputs' });
      expect(within(inputs).getAllByRole('table')).toHaveLength(1);
      expect(
        within(inputs)
          .getAllByRole('columnheader')
          .map((heading) => heading.textContent)
      ).toEqual([
        'Household details',
        V2_CODEC_YEAR,
        'You',
        V2_CODEC_YEAR,
        'Your first dependent',
        V2_CODEC_YEAR,
      ]);
    });

    test("given a policy with a period after the report's year then Policy changes lists each period with its start and end", async () => {
      // Given
      const [creditIncrease] = reformPolicyItem.parameter_values;
      mockFetchPolicy.mockResolvedValue({
        ...reformPolicyItem,
        parameter_values: [
          { ...creditIncrease, end_date: '2027-12-31T00:00:00Z' },
          {
            ...creditIncrease,
            id: 'b0000000-0000-4000-8000-000000000002',
            value: 3000,
            start_date: '2028-01-01T00:00:00Z',
          },
        ],
      });

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await policyColumnHeadings()).toEqual([
        'Change',
        'Current law',
        'After',
        'Start',
        'End',
      ]);
      const periods = within(screen.getByRole('table', { name: 'Policy changes' }))
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .slice(1)
            .map((cell) => cell.textContent)
        );
      expect(periods).toEqual([
        ['2500', 'Jan 1, 2026', 'Dec 31, 2027'],
        ['3000', 'Jan 1, 2028', 'No end date'],
      ]);
    });

    test('given a baseline policy without a name then the table heads its column Custom baseline policy', async () => {
      // Given
      compareWithSavedReform(null);

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await policyColumnHeadings()).toContain('Custom baseline policy');
    });
  });

  describe('dynamics', () => {
    /** The report with these dynamics, null for none, on its sides. */
    function reportWithDynamics(baselineDynamicId: string | null, reformDynamicId: string) {
      const report = householdReportItem();
      return {
        ...report,
        baseline_simulation: { ...report.baseline_simulation!, dynamic_id: baselineDynamicId },
        reform_simulation: { ...report.reform_simulation!, dynamic_id: reformDynamicId },
      };
    }

    test('given a report whose sides have a dynamic then a Model assumptions section follows Policy changes, listing its values', async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      mockWaitForReport.mockResolvedValue(reportWithDynamics(V2_DYNAMIC_ID, V2_DYNAMIC_ID));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const dynamics = await screen.findByRole('region', { name: 'Model assumptions' });
      expect((await within(dynamics).findAllByText('-5%')).length).toBeGreaterThan(0);
      const policy = screen.getByRole('region', { name: 'Policy changes' });
      expect(
        policy.compareDocumentPosition(dynamics) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(mockFetchDynamic).toHaveBeenCalledWith('us', V2_DYNAMIC_ID);
    });

    test('given a report whose sides have a dynamic then Model assumptions is drawn by the same card component as Policy changes, with "Default value" in place of "Current law"', async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      mockWaitForReport.mockResolvedValue(reportWithDynamics(V2_DYNAMIC_ID, V2_DYNAMIC_ID));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const dynamics = await screen.findByRole('region', { name: 'Model assumptions' });
      await within(dynamics).findAllByText('-5%');
      const policy = screen.getByRole('region', { name: 'Policy changes' });
      const policyHeading = within(policy).getByRole('heading', {
        level: 2,
        name: 'Policy changes',
      });
      const dynamicsHeading = within(dynamics).getByRole('heading', {
        level: 2,
        name: 'Model assumptions',
      });
      expect(dynamics.tagName).toBe(policy.tagName);
      expect(dynamics.getAttribute('style')).toBe(policy.getAttribute('style'));
      expect(dynamicsHeading.className).toBe(policyHeading.className);
      expect(dynamicsHeading.getAttribute('style')).toBe(policyHeading.getAttribute('style'));
      expect(dynamicsHeading.innerHTML).toBe(
        policyHeading.innerHTML.replace('Policy changes', 'Model assumptions')
      );
      expect(within(dynamics).getByRole('columnheader', { name: 'Default value' })).toBeVisible();
      expect(
        within(dynamics).queryByRole('columnheader', { name: 'Current law' })
      ).not.toBeInTheDocument();
    });

    /** The header row's cells as text, blank ones included: where each column sits. */
    const headerRowCells = (table: HTMLElement) =>
      [...table.querySelectorAll('thead tr > *')].map((cell) => cell.textContent ?? '');
    /** The first body row's cells as text. */
    const firstRowCells = (table: HTMLElement) =>
      [...table.querySelectorAll('tbody tr:first-child > *')].map((cell) => cell.textContent ?? '');

    /** A table's header cells with a baseline column: the name, the first value column, the baseline's, After, then the dates. */
    const WITH_BASELINE = (firstColumn: string, baselineColumn: string) => [
      'Change',
      firstColumn,
      baselineColumn,
      'After',
      'Start',
      'End',
    ];

    /** The Policy changes and Model assumptions tables, once each has drawn its values. */
    async function reportTables() {
      const dynamics = await screen.findByRole('region', { name: 'Model assumptions' });
      const dynamicsTable = await within(dynamics).findByRole('table', {
        name: 'Model assumptions',
      });
      const policy = screen.getByRole('region', { name: 'Policy changes' });
      await within(policy).findByText(CTC_AMOUNT);
      return { policyTable: within(policy).getByRole('table'), dynamicsTable };
    }

    test('given the same dynamic on both sides then both tables show Baseline and After, each in its own column, with their dates, as the baseline has a dynamic', async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      mockWaitForReport.mockResolvedValue(reportWithDynamics(V2_DYNAMIC_ID, V2_DYNAMIC_ID));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const { policyTable, dynamicsTable } = await reportTables();
      expect(headerRowCells(policyTable)).toEqual(WITH_BASELINE('Current law', 'Baseline'));
      expect(headerRowCells(dynamicsTable)).toEqual(WITH_BASELINE('Default value', 'Baseline'));
      // The baseline's policy is current law: its column holds current law's value.
      const [, currentLaw, baselineValue] = firstRowCells(policyTable);
      expect(baselineValue).toBe(currentLaw);
    });

    test('given a dynamic on the reform alone and a current-law baseline then neither table shows Baseline', async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      mockWaitForReport.mockResolvedValue(reportWithDynamics(null, V2_DYNAMIC_ID));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const { policyTable, dynamicsTable } = await reportTables();
      expect(headerRowCells(policyTable)).toEqual([
        'Change',
        'Current law',
        'After',
        'Start',
        'End',
      ]);
      expect(headerRowCells(dynamicsTable)).toEqual([
        'Change',
        'Default value',
        'After',
        'Start',
        'End',
      ]);
    });

    test("given a different dynamic on each side then both tables show Baseline, and each column sits under the other table's", async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      mockFetchDynamic.mockImplementation(async (_countryId: string, dynamicId: string) =>
        dynamicId === V2_DYNAMIC_ID
          ? v2DynamicItem()
          : v2DynamicItem(REPLACEMENT_V2_DYNAMIC_ID, [
              {
                parameterId: US_INCOME_ELASTICITY_ID,
                parameterName: US_INCOME_ELASTICITY,
                value: -0.1,
              },
            ])
      );
      mockWaitForReport.mockResolvedValue(
        reportWithDynamics(V2_DYNAMIC_ID, REPLACEMENT_V2_DYNAMIC_ID)
      );

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const { policyTable, dynamicsTable } = await reportTables();
      const columnWidths = (table: HTMLElement) =>
        [...table.querySelectorAll('col')].map((column) => column.style.width);
      expect(headerRowCells(policyTable)).toEqual(WITH_BASELINE('Current law', 'Baseline'));
      expect(headerRowCells(dynamicsTable)).toEqual(WITH_BASELINE('Default value', 'Baseline'));
      expect(columnWidths(policyTable)).toHaveLength(6);
      expect(columnWidths(policyTable)).toEqual(columnWidths(dynamicsTable));
    });

    test("given a report compared with a saved reform, with a dynamic on both sides, then both tables name the baseline's column after that reform", async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      compareWithSavedReform(BASELINE_REFORM_NAME);
      const report = reportWithDynamics(V2_DYNAMIC_ID, V2_DYNAMIC_ID);
      mockWaitForReport.mockResolvedValue({
        ...report,
        baseline_simulation: { ...report.baseline_simulation!, policy_id: BASELINE_POLICY_ID },
      });

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const { policyTable, dynamicsTable } = await reportTables();
      expect(headerRowCells(policyTable)).toEqual(
        WITH_BASELINE('Current law', BASELINE_REFORM_NAME)
      );
      expect(headerRowCells(dynamicsTable)).toEqual(
        WITH_BASELINE('Default value', BASELINE_REFORM_NAME)
      );
    });

    test("given a baseline policy that could not be loaded, with a dynamic on both sides, then Model assumptions heads the baseline's column Baseline, alone on the page", async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      const report = reportWithDynamics(V2_DYNAMIC_ID, V2_DYNAMIC_ID);
      mockWaitForReport.mockResolvedValue({
        ...report,
        baseline_simulation: { ...report.baseline_simulation!, policy_id: BASELINE_POLICY_ID },
      });
      mockFetchPolicy.mockImplementation(async (_countryId: string, policyId: string) => {
        if (policyId === BASELINE_POLICY_ID) {
          throw new Error('The policy could not be read.');
        }
        return reformPolicyItem;
      });

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const dynamics = await screen.findByRole('region', { name: 'Model assumptions' });
      const table = await within(dynamics).findByRole('table', { name: 'Model assumptions' });
      const policy = screen.getByRole('region', { name: 'Policy changes' });
      await within(policy).findByRole('button', { name: 'Try again' });
      expect(headerRowCells(table)).toEqual([
        'Change',
        'Default value',
        'Baseline / After',
        'Start',
        'End',
      ]);
    });

    test("given a report with no dynamic then its Policy changes table takes the widths its contents need, as a society-wide report's does", async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const policy = await screen.findByRole('region', { name: 'Policy changes' });
      await within(policy).findByText(CTC_AMOUNT);
      const table = within(policy).getByRole('table');
      expect(table.querySelector('col')).toBeNull();
      expect(table).not.toHaveStyle({ tableLayout: 'fixed' });
    });

    test('given a report with no dynamic then it has no Model assumptions section', async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByRole('region', { name: 'Policy changes' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Model assumptions' })).not.toBeInTheDocument();
      expect(mockFetchDynamic).not.toHaveBeenCalled();
    });
  });
});
