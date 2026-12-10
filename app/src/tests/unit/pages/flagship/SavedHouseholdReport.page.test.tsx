import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import {
  V2HouseholdReportFailedError,
  V2HouseholdReportNotRunError,
  V2HouseholdReportOutOfDateError,
  V2NotHouseholdReportError,
} from '@/api/v2HouseholdReports';
import { V2ApiError } from '@/api/v2UserClient';
import SavedHouseholdReportPage from '@/pages/flagship/SavedHouseholdReport.page';
import metadataReducer from '@/reducers/metadataReducer';
import { TEST_CURRENT_LAW_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  householdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import { REMOVED_PARAMETER } from '@/tests/fixtures/pages/flagship/reportAutomaticRerunMocks';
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
const mockSharedReport = vi.fn();
const mockWaitForReport = vi.fn();
const mockCompleteReport = vi.fn();
const mockFetchNewestRun = vi.fn();
const mockFetchStoredHousehold = vi.fn();
const mockFetchPolicy = vi.fn();
vi.mock('@/hooks/useFlagshipStores', () => ({
  useFlagshipReportStore: () => ({ store: {}, isAccount: mockIsAccount, scope: 'test' }),
  useSharedReport: (link: string | undefined) => mockSharedReport(link),
  useReportRecordQuery: () => ({ data: null, isLoading: false }),
}));
vi.mock('@/api/v2HouseholdReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdReports')>()),
  waitForV2HouseholdReport: (...args: unknown[]) => mockWaitForReport(...args),
  completeV2HouseholdReport: (...args: unknown[]) => mockCompleteReport(...args),
}));
vi.mock('@/api/v2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Reports')>()),
  fetchNewestV2ReportRun: (...args: unknown[]) => mockFetchNewestRun(...args),
}));
vi.mock('@/api/v2Households', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Households')>()),
  fetchV2Household: (...args: unknown[]) => mockFetchStoredHousehold(...args),
}));
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  fetchV2PolicyItem: (...args: unknown[]) => mockFetchPolicy(...args),
}));
let mockVariablesStatus: 'ready' | 'loading' = 'ready';
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: mockVariablesStatus, message: null, retry: vi.fn() }),
}));
// The breakdowns, tested on their own: a stand-in shows the policies they are given.
vi.mock('@/components/flagship/report/household/HouseholdBreakdowns', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/components/flagship/report/household/HouseholdBreakdowns')
  >()),
  default: ({ source }: { source: { baselinePolicyId: string; reformPolicyId: string } }) => (
    <div aria-label="Breakdown">{`${source.baselinePolicyId} · ${source.reformPolicyId}`}</div>
  ),
}));

/** The saved report as anyone holding its link reads it, naming the report and its current run. */
function sharedReport(reportRunId: string | null = V2_HOUSEHOLD_REPORT_IDS.RUN) {
  const record: FlagshipReportRecord = {
    id: SAVED_REPORT_ID,
    countryId: 'us',
    apiReportId: null,
    reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
    reportRunId,
    title: SAVED_REPORT_NAME,
    sourceNote: null,
    createdAt: '2026-12-03T10:00:00Z',
  };
  return { data: { record, baselineReform: null }, isLoading: false, isError: false };
}

function renderSavedReport({ link, runId = null }: { link: string; runId?: string | null }) {
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentLawId: TEST_CURRENT_LAW_ID,
      },
    },
  });
  render(
    <Provider store={store}>
      <QueryClientProvider client={testQueryClient()}>
        <SavedHouseholdReportPage countryId="us" link={link} runId={runId} />
      </QueryClientProvider>
    </Provider>
  );
}

/** The run each read of the report asked for. */
function runsRead(): (string | null)[] {
  return mockWaitForReport.mock.calls.map(([, , runId]) => runId as string | null);
}

describe('SavedHouseholdReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAccount = true;
    mockVariablesStatus = 'ready';
    mockSharedReport.mockReturnValue(sharedReport());
    mockWaitForReport.mockResolvedValue(householdReportItem());
    mockCompleteReport.mockImplementation(async (report: unknown) => report);
    mockFetchNewestRun.mockResolvedValue({ kind: 'household', runId: OTHER_RUN_ID });
    mockFetchStoredHousehold.mockResolvedValue(
      storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data)
    );
    mockFetchPolicy.mockResolvedValue(reformPolicyItem);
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

  test('given a report whose run failed then it says so, with the reason, and offers no Try again', async () => {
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

  test("given a saved report then its Policy section shows the reform's changes, read from the report's own policy", async () => {
    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy' });
    expect(await within(policy).findByText(CTC_AMOUNT)).toBeInTheDocument();
    // Current law has no policy to read.
    expect(mockFetchPolicy.mock.calls).toEqual([['us', REFORM_POLICY_ID]]);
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

  test('given an older run that lacks variables the page reads then its stored result shows, with a notice that a re-run shows every figure', async () => {
    // Given: the run's versions are older than the current ones, so no extra calculation runs
    mockCompleteReport.mockRejectedValue(
      new V2HouseholdReportOutOfDateError(householdReportItem(), ['eitc'])
    );

    // When
    renderSavedReport({ link: SAVED_REPORT_ID });

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(
      screen.getByText(/calculated on an older version of the model, so some of its figures/)
    ).toBeInTheDocument();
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

  test("given an older run whose policy hasn't been read yet then the older-version notice asks for a re-run only once the policy shows none missing", async () => {
    // Given: the policy is read only after the run's extra calculation has been refused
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
});
