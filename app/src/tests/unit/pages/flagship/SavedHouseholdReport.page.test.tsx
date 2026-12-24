import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { V2HouseholdCalculationOutput } from '@/api/v2HouseholdCalculations';
import {
  V2HouseholdReportFailedError,
  V2HouseholdReportNotRunError,
  V2HouseholdReportOutOfDateError,
  V2NotHouseholdReportError,
} from '@/api/v2HouseholdReports';
import { V2ApiError } from '@/api/v2UserClient';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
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
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import {
  REMOVED_PARAMETER,
  UPDATING_TITLE,
} from '@/tests/fixtures/pages/flagship/reportAutomaticRerunMocks';
import {
  CTC_AMOUNT,
  V2_REFORM_POLICY,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/**
 * A saved household report, opened by its link: with accounts, a saved
 * report's ID, shown at the run `?run=` names, else at the saved report's
 * current run; without accounts, the household report's own ID, at the run
 * `?run=` names, else at its newest run. No route renders it before the
 * switch.
 */

const SAVED_REPORT_ID = 'abababab-abab-4bab-8bab-abababababab';
const SAVED_REPORT_NAME = 'Our family under the EITC bill';
/** A run of the report other than the saved report's current one. */
const OTHER_RUN_ID = 'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd';
/** The report's reform policy (`/v2/policies`); its baseline is current law, which has none. */
const REFORM_POLICY_ID = householdReportItem().reform_simulation?.policy_id as string;
/** The reform policy as API v2 answers it: a larger Child Tax Credit. */
const reformPolicyItem = { ...V2_REFORM_POLICY, id: REFORM_POLICY_ID };

let mockIsAccount = true;
/** The reader's own saved report the link names; null for a reader who isn't its owner. */
let mockOwnRecord: FlagshipReportRecord | null = null;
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
/**
 * Whether the model assumptions' category has loaded, as on API v2's
 * routes: on API v1's, which these tests use, it is empty, so the
 * dynamics' section can't name their parameters.
 */
let mockModelAssumptionsLoaded = false;

/**
 * App v3 on API v1's routes: V3_API_ROUTES is 'v1', so the parameters the
 * Policy section names are the store's, not loaded from API v2's catalog.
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
    data: mockOwnRecord,
    isLoading: false,
    isError: false,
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
// are given, and the API it is told the report's policies are on.
vi.mock('@/components/flagship/report/household/HouseholdBreakdowns', async (importOriginal) => {
  const { useReportCalculationRoutes } = await import('@/contexts/ReportCalculationRoutesContext');
  return {
    ...(await importOriginal<
      typeof import('@/components/flagship/report/household/HouseholdBreakdowns')
    >()),
    default: function BreakdownStandIn({
      source,
    }: {
      source: { baselinePolicyId: string; reformPolicyId: string };
    }) {
      return (
        <>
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

/** The saved report as anyone holding its link reads it, naming the report and its current run. */
function sharedReport(reportRunId: string | null = V2_HOUSEHOLD_REPORT_IDS.RUN) {
  return {
    data: { record: savedReportRecord(reportRunId), baselineReform: null },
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
  search = '',
}: {
  link: string;
  runId?: string | null;
  search?: string;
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
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const pageAtRun = (pageSearch: string, pageRunId: string | null) => (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <NavigationProvider value={navigation}>
          <LocationProvider value={{ pathname: `/us/report/${link}`, search: pageSearch }}>
            <SavedHouseholdReportPage countryId="us" link={link} runId={pageRunId} />
          </LocationProvider>
        </NavigationProvider>
      </QueryClientProvider>
    </Provider>
  );
  const pageAt = (pageSearch: string) => pageAtRun(pageSearch, runId);
  const view = render(pageAt(search));
  return {
    navigation,
    openAt: (nextSearch: string) => view.rerender(pageAt(nextSearch)),
    /** Shows the page at a run's own link (`?run=`), as following the page's move there does. */
    openAtRun: (nextRunId: string) => view.rerender(pageAtRun(`?run=${nextRunId}`, nextRunId)),
  };
}

/** The run each read of the report asked for. */
function runsRead(): (string | null)[] {
  return mockWaitForReport.mock.calls.map(([, , runId]) => runId as string | null);
}

describe('SavedHouseholdReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAccount = true;
    mockOwnRecord = null;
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
    mockModelAssumptionsLoaded = false;
  });

  test("given a saved report's link then its report is read at the saved report's current run, and shows under its name", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByRole('heading', { name: SAVED_REPORT_NAME })).toBeInTheDocument();
    const result = await screen.findByRole('region', { name: 'Household impact' });
    expect(
      within(result).getByRole('group', { name: 'Change in annual net income' })
    ).toBeInTheDocument();
    expect(mockSharedReport).toHaveBeenCalledWith(SAVED_REPORT_ID);
    expect(runsRead()).toEqual([V2_HOUSEHOLD_REPORT_IDS.RUN]);
    expect(mockWaitForReport.mock.calls[0][1]).toBe(V2_HOUSEHOLD_REPORT_IDS.REPORT);
  });

  test("given a saved report's link naming another run then that run is read", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID, runId: OTHER_RUN_ID });

    // Then
    await screen.findByRole('region', { name: 'Household impact' });
    expect(runsRead()).toEqual([OTHER_RUN_ID]);
  });

  test("given a link without accounts and without a run then the report's newest run is read", async () => {
    // Given
    mockIsAccount = false;

    // When
    renderSavedReport({ link: V2_HOUSEHOLD_REPORT_IDS.REPORT });

    // Then
    await screen.findByRole('region', { name: 'Household impact' });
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
    await screen.findByRole('region', { name: 'Household impact' });
    expect(runsRead()).toEqual([V2_HOUSEHOLD_REPORT_IDS.RUN]);
    expect(mockFetchNewestRun).not.toHaveBeenCalled();
  });

  test('given a saved report with no current run then it says the report has not been calculated, and reads nothing', async () => {
    // Given
    mockSharedReport.mockReturnValue(sharedReport(null));

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(
      await screen.findByText('This household report has not been calculated')
    ).toBeInTheDocument();
    expect(mockWaitForReport).not.toHaveBeenCalled();
  });

  test('given a link no saved report has then the report is not found', async () => {
    // Given
    mockSharedReport.mockReturnValue({ data: null, isLoading: false, isError: false });

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByText('This report could not be found')).toBeInTheDocument();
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

  test("given a report whose run failed, opened by a reader who isn't its owner, then it says so, with the reason, and offers no Try again", async () => {
    // Given
    mockWaitForReport.mockRejectedValue(
      new V2HouseholdReportFailedError('The model has no input named eitc_bonus.')
    );

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(
      await screen.findByText("This household report's calculation failed")
    ).toBeInTheDocument();
    expect(screen.getByText('The model has no input named eitc_bonus.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument();
  });

  test('given a report read with no run then it says the report has not been calculated', async () => {
    // Given
    mockWaitForReport.mockRejectedValue(new V2HouseholdReportNotRunError());

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(
      await screen.findByText('This household report has not been calculated')
    ).toBeInTheDocument();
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
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
  });

  test('given a calculated report then no SPM methodology footnote shows', async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    await screen.findByRole('region', { name: 'Household impact' });
    expect(screen.queryByLabelText(/SPM .* methodology/)).not.toBeInTheDocument();
    expect(screen.queryByText('Supplemental Poverty Measure methodology')).not.toBeInTheDocument();
  });

  test("given a report of current law against a reform then the breakdowns compare the report's own policies", async () => {
    // Given
    const user = userEvent.setup();
    renderSavedReport({ link: SAVED_REPORT_ID });
    const result = await screen.findByRole('region', { name: 'Household impact' });

    // When
    await user.click(within(result).getByRole('tab', { name: 'Net income' }));

    // Then
    expect(screen.getByLabelText('Breakdown')).toHaveTextContent(
      `${TEST_CURRENT_LAW_ID} · ${householdReportItem().reform_simulation?.policy_id}`
    );
  });

  test("given a saved report then its breakdowns are told the report's policies are on API v2, whatever V3_API_ROUTES is", async () => {
    // Given
    const user = userEvent.setup();
    renderSavedReport({ link: SAVED_REPORT_ID });
    const result = await screen.findByRole('region', { name: 'Household impact' });

    // When
    await user.click(within(result).getByRole('tab', { name: 'Net income' }));

    // Then
    expect(screen.getByText(/^Breakdowns calculate on API v[12]$/)).toHaveTextContent(
      'Breakdowns calculate on API v2'
    );
  });

  test("given a saved report then its Policy section shows the reform's changes, read from the report's own policy", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy' });
    expect(await within(policy).findByText(CTC_AMOUNT)).toBeInTheDocument();
    // Current law has no policy to read.
    expect(mockFetchPolicy.mock.calls).toEqual([['us', REFORM_POLICY_ID]]);
  });

  test('given a saved report then its Policy section has the heading Policy', async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy' });
    expect(within(policy).getByRole('heading', { level: 2, name: 'Policy' })).toBeVisible();
  });

  test("given the report's policy could not be read then the Policy section says so, and Try again reads it again", async () => {
    // Given
    mockFetchPolicy
      .mockRejectedValueOnce(new V2ApiError(503, 'API v2 is unavailable.'))
      .mockResolvedValue(reformPolicyItem);
    const user = userEvent.setup();
    renderSavedReport({ link: SAVED_REPORT_ID });
    const policy = await screen.findByRole('region', { name: 'Policy' });
    expect(
      await within(policy).findByText("The report's policies could not be loaded")
    ).toBeInTheDocument();

    // When
    await user.click(within(policy).getByRole('button', { name: /Try again/ }));

    // Then
    expect(await within(policy).findByText(CTC_AMOUNT)).toBeInTheDocument();
  });

  test('given a saved report then the run read is completed with any variables the page reads that it lacks', async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    await screen.findByRole('region', { name: 'Household impact' });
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
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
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
    const result = screen.getByRole('region', { name: 'Household impact' });
    expect(missing.compareDocumentPosition(result) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
    const policy = await screen.findByRole('region', { name: 'Policy' });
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
    expect(screen.queryByRole('region', { name: 'Household impact' })).not.toBeInTheDocument();
  });

  describe('re-running', () => {
    const OUT_OF_DATE = 'These results are out of date';
    const RERUN_BUTTON = 'Re-run on the new version';
    const RECALCULATE_BUTTON = 'Recalculate on the same version';
    const CURRENT_VERSIONS_TEXT = `PolicyEngine.py ${V2_CALCULATION_POLICYENGINE_VERSION}, policyengine-us ${V2_CALCULATION_COUNTRY_PACKAGE_VERSION}`;
    const OLDER_VERSIONS_LINE = `policyengine.py v. ${V2_OLDER_HOUSEHOLD_VERSIONS.policyengine_version} · Calculated Dec. 3, 2026`;
    const RERUN_VERSIONS_LINE = `policyengine.py v. ${V2_CALCULATION_POLICYENGINE_VERSION} · Calculated Dec. 10, 2026`;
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

    test('given a calculated report then the .py version and the day its run was calculated show under its heading', async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(
        await screen.findByText(
          `policyengine.py v. ${V2_CALCULATION_POLICYENGINE_VERSION} · Calculated Dec. 3, 2026`
        )
      ).toBeInTheDocument();
    });

    test("given the owner's report calculated on older versions then it is out of date, and its re-run sends the Summary's variables and shows its progress over the stored results", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      readOutOfDateRuns();
      const user = userEvent.setup();
      renderSavedReport({ link: SAVED_REPORT_ID });
      expect(await screen.findByText(OUT_OF_DATE)).toBeInTheDocument();
      expect(screen.getByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();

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
      expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();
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
      expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();
      expect(screen.queryByText(OUT_OF_DATE)).not.toBeInTheDocument();
      await waitFor(() =>
        expect(mockUpdateRecord).toHaveBeenCalledWith(SAVED_REPORT_ID, {
          reportRunId: V2_HOUSEHOLD_RERUN_ID,
        })
      );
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
      expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();
      expect(mockRerunReport).toHaveBeenCalledTimes(2);
    });

    test("given someone else's shared report calculated on older versions then it is out of date, with no re-run", async () => {
      // Given
      readOutOfDateRuns();

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByText(OUT_OF_DATE)).toBeInTheDocument();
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

    test("given an admin owner's report on the current versions then the recalculation sits in the title's row, not under it", async () => {
      // Given
      mockOwnRecord = savedReportRecord();
      mockIsAdmin = true;

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const recalculate = await screen.findByRole('button', { name: RECALCULATE_BUTTON });
      const titleRow = screen.getByRole('heading', { level: 1 }).parentElement;
      expect(titleRow).toContainElement(recalculate);
    });

    test("given a reader who sees neither Publish nor the recalculation then the title row's empty button group takes no room", async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('region', { name: 'Household impact' });
      const buttonGroup = screen.getByRole('heading', { level: 1 }).nextElementSibling;
      expect(buttonGroup).toBeEmptyDOMElement();
      // Hidden while empty (CSS :empty), so a long title that fills the row
      // doesn't leave the group on a second row, with a gap above it.
      expect(buttonGroup).toHaveClass('tw:empty:hidden');
    });

    test("given an owner who isn't an admin with a report on the current versions then nothing is offered", async () => {
      // Given
      mockOwnRecord = savedReportRecord();

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      await screen.findByRole('region', { name: 'Household impact' });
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

    test("given the owner's report whose run failed and the model's variables could not be loaded then it says both, with the variables' Try again", async () => {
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
        await screen.findByText("This household report's calculation failed")
      ).toBeInTheDocument();
      expect(screen.getByText("The model's variables could not be loaded")).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /Try again/ })).toHaveLength(1);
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
      expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();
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
        expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();
        expect(screen.getByText(OLDER_VERSIONS_LINE)).toBeInTheDocument();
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
        expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();

        // When
        cleanup();
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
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

      test("given the model's variables could not be loaded then the owner's out-of-date report runs nothing by itself", async () => {
        // Given: a re-run lists the model's variables
        mockOwnRecord = savedReportRecord();
        mockVariablesStatus = 'error';

        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByText(OUT_OF_DATE)).toBeInTheDocument();
        await settle();
        expect(mockRerunReport).not.toHaveBeenCalled();
      });

      test("given the owner's policy not read yet then nothing runs by itself until it is, and then the report runs again", async () => {
        // Given
        mockOwnRecord = savedReportRecord();
        let answerPolicyRead: (policy: typeof checkedPolicyItem) => void = () => {};
        mockFetchPolicy.mockReturnValue(
          new Promise((resolve) => {
            answerPolicyRead = resolve;
          })
        );
        renderSavedReport({ link: SAVED_REPORT_ID });
        expect(await screen.findByText(OUT_OF_DATE)).toBeInTheDocument();
        await settle();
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

      test("given someone else's shared report then it shows out of date, and runs nothing by itself", async () => {
        // When
        renderSavedReport({ link: SAVED_REPORT_ID });

        // Then
        expect(await screen.findByText(OUT_OF_DATE)).toBeInTheDocument();
        await settle();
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

      test("given the owner's policy sets a parameter the model no longer has then the page names it, with no Re-run button, and runs nothing by itself", async () => {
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
        expect(screen.getByText(OUT_OF_DATE)).toBeInTheDocument();
        await settle();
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

  describe('page tabs', () => {
    /** The `?tab=` value of the Run history tab. */
    const RUN_HISTORY_TAB = 'runs';
    /** The `?tab=` value of the Python tab. */
    const PYTHON_TAB = 'python';
    /** The SPM calculation's runtime versions a full receipt records (synthetic). */
    const SPM_RUNTIME_VERSIONS = { CORE: '3.23.0', SPM_CALCULATOR: '0.4.0' } as const;
    const SHOWN_RUN_ENTRY = `December 3, 2026 · Complete · PolicyEngine.py ${V2_CALCULATION_POLICYENGINE_VERSION}, policyengine-us ${V2_CALCULATION_COUNTRY_PACKAGE_VERSION} · Shown · Current`;
    const OTHER_RUN_ENTRY = `December 10, 2026 · Complete · PolicyEngine.py ${V2_CALCULATION_POLICYENGINE_VERSION}, policyengine-us ${V2_CALCULATION_COUNTRY_PACKAGE_VERSION} · View`;

    /** The report's runs, newest first: a later run, then the one the saved report shows. */
    function listTwoRuns() {
      mockListRuns.mockResolvedValue({
        report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
        kind: 'household',
        items: [rerunHouseholdReportItem('succeeded').run, householdReportItem().run],
        current_versions: householdReportItem().current_versions,
      });
    }

    test('given a report with more than one run then it has Overview and Run history tabs, and opening Run history adds it to the address', async () => {
      // Given
      listTwoRuns();
      const user = userEvent.setup();
      const { navigation } = renderSavedReport({ link: SAVED_REPORT_ID });
      expect(await screen.findByRole('tab', { name: 'Overview' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();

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
      const history = await screen.findByRole('list', { name: 'Run history' });
      expect(
        within(history)
          .getAllByRole('listitem')
          .map((entry) => entry.textContent)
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
      expect(screen.queryByRole('region', { name: 'Household impact' })).not.toBeInTheDocument();
    });

    test('given the Run history tab then going back to Overview shows the results again', async () => {
      // Given
      listTwoRuns();
      const { openAt } = renderSavedReport({
        link: SAVED_REPORT_ID,
        search: `?tab=${RUN_HISTORY_TAB}`,
      });
      await screen.findByRole('list', { name: 'Run history' });

      // When
      openAt('');

      // Then
      expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
    });

    test('given a report with one run then once its result shows it has Overview and Python tabs, and no Run history tab', async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
      const sections = screen.getByRole('tablist', { name: 'Report sections' });
      expect(
        within(sections)
          .getAllByRole('tab')
          .map((tab) => tab.textContent)
      ).toEqual(['Overview', 'Python']);
      expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
    });

    test('given the household still being read then the page has no tabs', async () => {
      // Given
      mockFetchStoredHousehold.mockReturnValue(new Promise(() => undefined));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByText('Reading the household')).toBeInTheDocument();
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

    test('given a report whose sides have a dynamic then a Model assumptions section follows Policy, listing its values', async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      mockWaitForReport.mockResolvedValue(reportWithDynamics(V2_DYNAMIC_ID, V2_DYNAMIC_ID));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const dynamics = await screen.findByRole('region', { name: 'Model assumptions' });
      expect((await within(dynamics).findAllByText('-5%')).length).toBeGreaterThan(0);
      const policy = screen.getByRole('region', { name: 'Policy' });
      expect(
        policy.compareDocumentPosition(dynamics) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(mockFetchDynamic).toHaveBeenCalledWith('us', V2_DYNAMIC_ID);
    });

    test('given a report whose sides have a dynamic then Model assumptions is drawn by the same card component as Policy, with "Default value" in place of "Current law"', async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      mockWaitForReport.mockResolvedValue(reportWithDynamics(V2_DYNAMIC_ID, V2_DYNAMIC_ID));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const dynamics = await screen.findByRole('region', { name: 'Model assumptions' });
      await within(dynamics).findAllByText('-5%');
      const policy = screen.getByRole('region', { name: 'Policy' });
      const policyHeading = within(policy).getByRole('heading', { level: 2, name: 'Policy' });
      const dynamicsHeading = within(dynamics).getByRole('heading', {
        level: 2,
        name: 'Model assumptions',
      });
      expect(dynamics.tagName).toBe(policy.tagName);
      expect(dynamics.getAttribute('style')).toBe(policy.getAttribute('style'));
      expect(dynamicsHeading.className).toBe(policyHeading.className);
      expect(dynamicsHeading.getAttribute('style')).toBe(policyHeading.getAttribute('style'));
      expect(dynamicsHeading.innerHTML).toBe('Model assumptions');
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

    /** The Policy and Model assumptions tables, once each has drawn its values. */
    async function reportTables() {
      const dynamics = await screen.findByRole('region', { name: 'Model assumptions' });
      const dynamicsTable = await within(dynamics).findByRole('table', {
        name: 'Model assumptions',
      });
      const policy = screen.getByRole('region', { name: 'Policy' });
      await within(policy).findByText(CTC_AMOUNT);
      return { policyTable: within(policy).getByRole('table'), dynamicsTable };
    }

    test('given the same dynamic on both sides then both tables show Baseline and Reform, each in its own column, as the baseline has a dynamic', async () => {
      // Given
      mockModelAssumptionsLoaded = true;
      mockWaitForReport.mockResolvedValue(reportWithDynamics(V2_DYNAMIC_ID, V2_DYNAMIC_ID));

      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      const { policyTable, dynamicsTable } = await reportTables();
      expect(headerRowCells(policyTable)).toEqual(['Change', 'Current law', 'Baseline', 'Reform']);
      expect(headerRowCells(dynamicsTable)).toEqual([
        'Change',
        'Default value',
        'Baseline',
        'Reform',
      ]);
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
      expect(headerRowCells(policyTable)).toEqual(['Change', 'Current law', 'Reform']);
      expect(headerRowCells(dynamicsTable)).toEqual(['Change', 'Default value', 'Reform']);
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
      expect(headerRowCells(policyTable)).toEqual(['Change', 'Current law', 'Baseline', 'Reform']);
      expect(headerRowCells(dynamicsTable)).toEqual([
        'Change',
        'Default value',
        'Baseline',
        'Reform',
      ]);
      expect(columnWidths(policyTable)).toHaveLength(4);
      expect(columnWidths(policyTable)).toEqual(columnWidths(dynamicsTable));
    });

    test('given a report with no dynamic then it has no Model assumptions section', async () => {
      // When
      renderSavedReport({ link: SAVED_REPORT_ID });

      // Then
      expect(await screen.findByRole('region', { name: 'Policy' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Model assumptions' })).not.toBeInTheDocument();
      expect(mockFetchDynamic).not.toHaveBeenCalled();
    });
  });
});
