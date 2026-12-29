import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { ApiStoreContext } from '@/api/v2Associations';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { householdFromV2Item } from '@/models/household/v2DocumentCodec';
import SavedHouseholdReportPage from '@/pages/flagship/SavedHouseholdReport.page';
import metadataReducer from '@/reducers/metadataReducer';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { TEST_CURRENT_LAW_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { V2_DYNAMIC_ID, v2DynamicItem } from '@/tests/fixtures/api/savedDynamicMocks';
import {
  householdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { createTestApiContext } from '@/tests/fixtures/api/v2UserMocks';
import {
  COMPARED_REFORM_LABEL,
  FOUND_SAVED_HOUSEHOLD_ID,
  FOUND_SAVED_HOUSEHOLD_NAME,
  HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
  HOUSEHOLD_REPORT_POLICY_IDS,
  HOUSEHOLD_REPORT_REFORM_ID,
  HOUSEHOLD_REPORT_TITLE,
  OTHER_DYNAMIC_ID,
} from '@/tests/fixtures/components/flagship/report/household/societyWideReportSectionMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import {
  CTC_AMOUNT,
  V2_REFORM_POLICY,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/**
 * A household report's owner goes on from it: to a society-wide report
 * with the same policies, dynamic and year (SocietyWideReportSection,
 * tested on its own and stood in for here), and back to Build with "Edit
 * in Build". Other readers get neither.
 */

/** The owner's user-report association for the household report: the link's ID. */
const SAVED_REPORT_ID = 'abababab-abab-4bab-8bab-abababababab';
/** A report kept only in this browser links its base report. */
const BROWSER_RECORD_ID = 'lfr-household-report';
const REFORM_POLICY_ID = householdReportItem().reform_simulation?.policy_id as string;
const reformPolicyItem = { ...V2_REFORM_POLICY, id: REFORM_POLICY_ID };
/** The policy the reform is compared with: a smaller Child Tax Credit than the reform's. */
const comparedPolicyItem = {
  ...V2_REFORM_POLICY,
  id: HOUSEHOLD_REPORT_POLICY_IDS.COMPARED,
  parameter_values: V2_REFORM_POLICY.parameter_values.map((value) => ({ ...value, value: 2200 })),
};
const STORED_HOUSEHOLD = storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data);

let mockIsAccount = true;
let mockOwnRecord: FlagshipReportRecord | null = null;
let mockAccount: ApiStoreContext | null = null;
const mockSharedReport = vi.fn();
const mockWaitForReport = vi.fn();
const mockFetchStoredHousehold = vi.fn();
const mockFetchPolicy = vi.fn();
const mockFetchDynamic = vi.fn();
const mockFindByHousehold = vi.fn();
const mockListRuns = vi.fn();

vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));
vi.mock('@/hooks/useV3Parameters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Parameters')>()),
  useEnsureV3Parameters: () => ({
    status: 'ready',
    waiting: false,
    message: null,
    retry: vi.fn(),
  }),
}));
vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useFlagshipReportStore: () => ({
    store: { update: vi.fn() },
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
  useV3SavedWork: () => ({ account: mockAccount, scope: 'test' }),
}));
vi.mock('@/api/savedHouseholdStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedHouseholdStore')>()),
  ApiSavedHouseholdStore: class {
    findByHousehold(householdId: string) {
      return mockFindByHousehold(householdId);
    }
  },
}));
vi.mock('@/api/v2ReportRuns', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2ReportRuns')>()),
  listV2ReportRuns: (...args: unknown[]) => mockListRuns(...args),
}));
vi.mock('@/hooks/useV2ReportRuns', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV2ReportRuns')>()),
  useIsAdminUser: () => false,
}));
vi.mock('@/api/v2HouseholdReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdReports')>()),
  waitForV2HouseholdReport: (...args: unknown[]) => mockWaitForReport(...args),
  completeV2HouseholdReport: async (report: unknown) => report,
}));
vi.mock('@/api/v2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Reports')>()),
  fetchNewestV2ReportRun: async () => ({ kind: 'household', runId: V2_HOUSEHOLD_REPORT_IDS.RUN }),
  fetchV2Report: async () => householdReportItem(),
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
vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: 'ready', message: null, retry: vi.fn() }),
}));
vi.mock('@/components/flagship/report/household/HouseholdBreakdowns', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/components/flagship/report/household/HouseholdBreakdowns')
  >()),
  default: () => null,
}));
// The section, tested on its own: a stand-in names the provisions it was given.
vi.mock('@/components/flagship/report/household/SocietyWideReportSection', () => ({
  default: ({
    provisions,
    missingParameters,
  }: {
    provisions: RunReportProvision[] | null;
    missingParameters: string[];
  }) => (
    <section aria-label="Society-wide report section">
      {provisions === null
        ? 'Waiting for the reform'
        : provisions.map((provision) => provision.path).join(', ')}
      <span>Missing from the model: {missingParameters.join(', ') || 'none'}</span>
    </section>
  ),
}));

/** The owner's user-report association in their account, naming the household report. */
function ownAccountRecord(): FlagshipReportRecord {
  return {
    id: SAVED_REPORT_ID,
    countryId: 'us',
    apiReportId: null,
    reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
    reportRunId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    title: HOUSEHOLD_REPORT_TITLE,
    sourceNote: null,
    year: V2_CODEC_YEAR,
    createdAt: '2026-12-20T10:00:00Z',
    reformId: HOUSEHOLD_REPORT_REFORM_ID,
    baselineReformId: HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
  };
}

function sharedReport(
  record: FlagshipReportRecord = ownAccountRecord(),
  baselineReform: { name: string } | null = null
) {
  return { data: { record, baselineReform }, isLoading: false, isError: false };
}

/** The household report with both sides running the dynamic, or `sides` instead. */
function reportWithSides(
  sides: Partial<Pick<V2HouseholdReportItem, 'baseline_simulation' | 'reform_simulation'>>
): V2HouseholdReportItem {
  return { ...householdReportItem(), ...sides };
}

/** The household report comparing the reform with the owner's other saved reform. */
function reportComparedWithReform(): V2HouseholdReportItem {
  return reportWithSides({
    baseline_simulation: {
      ...householdReportItem().baseline_simulation!,
      policy_id: HOUSEHOLD_REPORT_POLICY_IDS.COMPARED,
    },
  });
}

function renderPage(link = SAVED_REPORT_ID) {
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentLawId: TEST_CURRENT_LAW_ID,
      },
    },
  });
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const { unmount } = render(
    <Provider store={store}>
      <QueryClientProvider client={testQueryClient()}>
        <NavigationProvider value={navigation}>
          <LocationProvider value={{ pathname: `/us/report/${link}`, search: '' }}>
            <SavedHouseholdReportPage countryId="us" link={link} runId={null} />
          </LocationProvider>
        </NavigationProvider>
      </QueryClientProvider>
    </Provider>
  );
  return { navigation, unmount };
}

const EDIT_IN_BUILD = { name: 'Edit in Build' };

describe('SavedHouseholdReportPage, going on from the report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDraftReform();
    mockIsAccount = true;
    mockOwnRecord = ownAccountRecord();
    mockAccount = createTestApiContext('us').context;
    mockSharedReport.mockReturnValue(sharedReport());
    mockWaitForReport.mockResolvedValue(householdReportItem());
    mockFetchStoredHousehold.mockResolvedValue(STORED_HOUSEHOLD);
    mockFetchPolicy.mockImplementation(async (_countryId: string, policyId: string) =>
      policyId === comparedPolicyItem.id ? comparedPolicyItem : reformPolicyItem
    );
    mockFetchDynamic.mockResolvedValue(v2DynamicItem());
    mockFindByHousehold.mockResolvedValue({
      id: FOUND_SAVED_HOUSEHOLD_ID,
      countryId: 'us',
      label: FOUND_SAVED_HOUSEHOLD_NAME,
      householdId: STORED_HOUSEHOLD.id,
      createdAt: '2026-12-20T10:00:00Z',
      updatedAt: '2026-12-20T10:00:00Z',
    });
    mockListRuns.mockResolvedValue({
      report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      kind: 'household',
      items: [householdReportItem().run],
      current_versions: householdReportItem().current_versions,
    });
  });

  test('given the owner in their account then the society-wide section is given the reform’s provisions, and Edit in Build is offered', async () => {
    // When
    renderPage();

    // Then
    const section = await screen.findByRole('region', { name: 'Society-wide report section' });
    await waitFor(() => expect(section).toHaveTextContent(CTC_AMOUNT));
    expect(section).toHaveTextContent('Missing from the model: none');
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    expect(edit).toBeEnabled();
    // It is on the cover, as small as the cover's other buttons.
    const cover = screen.getByRole('heading', { level: 1, name: HOUSEHOLD_REPORT_TITLE });
    expect(cover.closest('header')).toContainElement(edit);
    expect(edit).toHaveAttribute('data-size', 'sm');
    expect(edit).toHaveAttribute('data-variant', 'secondary');
  });

  test('given the owner in their account then the society-wide section shares a row of three with the two variation cards', async () => {
    // When
    renderPage();

    // Then: no column is narrower than a third, so no more fit
    const section = await screen.findByRole('region', { name: 'Society-wide report section' });
    const row = section.parentElement!;
    expect([...row.children]).toEqual([
      screen.getByRole('button', { name: 'Explore varying earnings' }),
      screen.getByRole('button', { name: 'Explore marginal tax rates' }),
      section,
    ]);
    expect(row.style.gridTemplateColumns).toContain('/ 3)');
  });

  test('given a reader who is not the owner then neither the section nor Edit in Build shows', async () => {
    // Given
    mockOwnRecord = null;

    // When
    renderPage();

    // Then
    await screen.findByRole('button', { name: 'Explore net income' });
    expect(
      screen.queryByRole('region', { name: 'Society-wide report section' })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', EDIT_IN_BUILD)).not.toBeInTheDocument();
  });

  test('given Edit in Build then Build opens with the reform, year, saved reform, dynamic and the owner’s saved household, and the report to update', async () => {
    // Given
    mockWaitForReport.mockResolvedValue(
      reportWithSides({
        baseline_simulation: {
          ...householdReportItem().baseline_simulation!,
          dynamic_id: V2_DYNAMIC_ID,
        },
        reform_simulation: {
          ...householdReportItem().reform_simulation!,
          dynamic_id: V2_DYNAMIC_ID,
        },
      })
    );
    const user = userEvent.setup();
    const { navigation } = renderPage();
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toBeEnabled());

    // When
    await user.click(edit);

    // Then
    expect(navigation.push).toHaveBeenCalledWith('/us/build');
    const draft = getDraftReform();
    expect(draft?.provisions.map((provision) => provision.path)).toEqual([CTC_AMOUNT]);
    expect(draft?.dynamics?.map((dynamic) => dynamic.path)).toEqual([US_INCOME_ELASTICITY]);
    expect(draft?.label).toBe(HOUSEHOLD_REPORT_TITLE);
    expect(draft?.year).toBe(Number(V2_CODEC_YEAR));
    expect(draft?.editingReformId).toBe(HOUSEHOLD_REPORT_REFORM_ID);
    expect(draft?.baselineReformId).toBeUndefined();
    expect(draft?.report).toEqual({
      id: SAVED_REPORT_ID,
      link: SAVED_REPORT_ID,
      name: HOUSEHOLD_REPORT_TITLE,
      reformId: HOUSEHOLD_REPORT_REFORM_ID,
      household: householdFromV2Item(STORED_HOUSEHOLD).toJSON(),
      parameters: [expect.objectContaining({ name: CTC_AMOUNT })],
    });
    expect(mockFindByHousehold).toHaveBeenCalledWith(STORED_HOUSEHOLD.id);
    expect(draft?.population).toEqual({
      scope: 'household',
      household: householdFromV2Item(STORED_HOUSEHOLD).toJSON(),
      householdName: FOUND_SAVED_HOUSEHOLD_NAME,
      savedHouseholdId: FOUND_SAVED_HOUSEHOLD_ID,
    });
  });

  test('given a report without a reform then Edit in Build takes its one policy, as the reform compared with current law, and that side’s dynamic', async () => {
    // Given
    // Its one policy is the owner's saved reform, kept as the compared one.
    mockOwnRecord = {
      ...ownAccountRecord(),
      reformId: null,
      baselineReformId: HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
    };
    mockWaitForReport.mockResolvedValue(
      reportWithSides({
        baseline_simulation: {
          ...householdReportItem().baseline_simulation!,
          policy_id: REFORM_POLICY_ID,
          dynamic_id: V2_DYNAMIC_ID,
        },
        reform_simulation: null,
      })
    );
    const user = userEvent.setup();
    renderPage();
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toBeEnabled());

    // When
    await user.click(edit);

    // Then
    const draft = getDraftReform();
    expect(draft?.provisions.map((provision) => provision.path)).toEqual([CTC_AMOUNT]);
    expect(draft?.dynamics?.map((dynamic) => dynamic.path)).toEqual([US_INCOME_ELASTICITY]);
    expect(mockFetchDynamic).toHaveBeenCalledWith('us', V2_DYNAMIC_ID);
    expect(draft?.editingReformId).toBe(HOUSEHOLD_REPORT_BASELINE_REFORM_ID);
    expect(draft?.baselineReformId).toBeUndefined();
    expect(draft?.report).toMatchObject({
      id: SAVED_REPORT_ID,
      reformId: HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
      reformStoredAsComparison: true,
    });
  });

  test('given a reform policy that holds a dynamic parameter then Build gets it among the dynamics', async () => {
    // Given
    const [ctcValue] = reformPolicyItem.parameter_values;
    mockFetchPolicy.mockResolvedValue({
      ...reformPolicyItem,
      parameter_values: [
        ctcValue,
        { ...ctcValue, id: 'elasticity', parameter_name: US_INCOME_ELASTICITY, value: -0.05 },
      ],
    });
    const user = userEvent.setup();
    renderPage();
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toBeEnabled());

    // When
    await user.click(edit);

    // Then
    const draft = getDraftReform();
    expect(draft?.provisions.map((provision) => provision.path)).toEqual([CTC_AMOUNT]);
    expect(draft?.dynamics?.map((dynamic) => dynamic.path)).toEqual([US_INCOME_ELASTICITY]);
  });

  test('given a report compared with another reform then Build compares with that policy, under its name and with its values', async () => {
    // Given
    mockWaitForReport.mockResolvedValue(reportComparedWithReform());
    mockSharedReport.mockReturnValue(
      sharedReport(ownAccountRecord(), { name: COMPARED_REFORM_LABEL })
    );
    const user = userEvent.setup();
    renderPage();
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toBeEnabled());

    // When
    await user.click(edit);

    // Then
    const draft = getDraftReform();
    expect(draft?.baselineReformId).toBe(HOUSEHOLD_REPORT_BASELINE_REFORM_ID);
    expect(draft?.comparison).toEqual({
      reformId: HOUSEHOLD_REPORT_BASELINE_REFORM_ID,
      label: COMPARED_REFORM_LABEL,
      v2PolicyId: HOUSEHOLD_REPORT_POLICY_IDS.COMPARED,
      parameters: [expect.objectContaining({ name: CTC_AMOUNT })],
    });
    expect(draft?.report?.id).toBe(SAVED_REPORT_ID);
  });

  test('given a comparison that none of the owner’s saved reforms names then Build compares with its policy', async () => {
    // Given
    mockOwnRecord = { ...ownAccountRecord(), baselineReformId: null };
    mockWaitForReport.mockResolvedValue(reportComparedWithReform());
    const user = userEvent.setup();
    renderPage();
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toBeEnabled());

    // When
    await user.click(edit);

    // Then
    expect(getDraftReform()?.comparison).toMatchObject({
      reformId: null,
      v2PolicyId: HOUSEHOLD_REPORT_POLICY_IDS.COMPARED,
    });
    expect(getDraftReform()?.report?.id).toBe(SAVED_REPORT_ID);
  });

  test('given a policy that sets a parameter the model no longer has then the society-wide section is told', async () => {
    // Given
    mockFetchPolicy.mockResolvedValue({ ...reformPolicyItem, missing_parameters: [CTC_AMOUNT] });

    // When
    renderPage();

    // Then
    const section = await screen.findByRole('region', { name: 'Society-wide report section' });
    await waitFor(() => expect(section).toHaveTextContent(`Missing from the model: ${CTC_AMOUNT}`));
  });

  test('given a dynamic that sets a parameter the model no longer has then the society-wide section is told', async () => {
    // Given
    const item = householdReportItem();
    mockWaitForReport.mockResolvedValue({
      ...item,
      baseline_simulation: { ...item.baseline_simulation!, dynamic_id: V2_DYNAMIC_ID },
      reform_simulation: { ...item.reform_simulation!, dynamic_id: V2_DYNAMIC_ID },
    });
    mockFetchDynamic.mockResolvedValue({
      ...v2DynamicItem(),
      missing_parameters: [US_INCOME_ELASTICITY],
    });

    // When
    renderPage();

    // Then
    const section = await screen.findByRole('region', { name: 'Society-wide report section' });
    await waitFor(() =>
      expect(section).toHaveTextContent(`Missing from the model: ${US_INCOME_ELASTICITY}`)
    );
  });

  test('given the dynamic is still being read then the society-wide section waits for it', async () => {
    // Given: API v2 answers that it had no published model to check the dynamic against
    const item = householdReportItem();
    mockWaitForReport.mockResolvedValue({
      ...item,
      baseline_simulation: { ...item.baseline_simulation!, dynamic_id: V2_DYNAMIC_ID },
      reform_simulation: { ...item.reform_simulation!, dynamic_id: V2_DYNAMIC_ID },
    });
    let answerDynamic: (dynamic: ReturnType<typeof v2DynamicItem>) => void = () => {};
    mockFetchDynamic.mockReturnValue(
      new Promise((resolve) => {
        answerDynamic = resolve;
      })
    );

    // When
    renderPage();

    // Then
    const section = await screen.findByRole('region', { name: 'Society-wide report section' });
    const edit = screen.getByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toHaveAttribute('title', 'Reading the dynamic'));
    expect(section).toHaveTextContent('Waiting for the reform');

    // When
    answerDynamic(v2DynamicItem());

    // Then
    await waitFor(() => expect(section).toHaveTextContent(CTC_AMOUNT));
    expect(section).toHaveTextContent('Missing from the model: none');
  });

  test('given the stored household could not be read then Edit in Build says the report could not be read', async () => {
    // Given
    mockFetchStoredHousehold.mockRejectedValue(new Error('Households are unavailable.'));

    // When
    renderPage();

    // Then
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toHaveAttribute('title', 'The report could not be read.'));
    expect(edit).toBeDisabled();
  });

  test('given the policy a report is compared with is still being read then both ways on wait for it', async () => {
    // Given
    mockWaitForReport.mockResolvedValue(reportComparedWithReform());
    mockFetchPolicy.mockImplementation((_countryId: string, policyId: string) =>
      policyId === comparedPolicyItem.id ? new Promise(() => {}) : Promise.resolve(reformPolicyItem)
    );

    // When
    renderPage();

    // Then
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toHaveAttribute('title', 'Reading the policies'));
    expect(edit).toBeDisabled();
    const section = await screen.findByRole('region', { name: 'Society-wide report section' });
    expect(section).toHaveTextContent('Waiting for the reform');
  });

  test('given the policy a report is compared with could not be read then Build is not opened without it, until it is read again', async () => {
    // Given
    mockWaitForReport.mockResolvedValue(reportComparedWithReform());
    mockFetchPolicy.mockImplementation(async (_countryId: string, policyId: string) => {
      if (policyId === comparedPolicyItem.id) {
        throw new Error('Policies are unavailable.');
      }
      return reformPolicyItem;
    });

    // When
    renderPage();

    // Then
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toHaveAttribute('title', 'The policies could not be read.'));
    expect(edit).toBeDisabled();

    // When: the policies are read again, from their own card
    mockFetchPolicy.mockImplementation(async (_countryId: string, policyId: string) =>
      policyId === comparedPolicyItem.id ? comparedPolicyItem : reformPolicyItem
    );
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() => expect(edit).toBeEnabled());
  });

  test('given the owner’s saved household could not be read then Edit in Build reads it again, and Build opens with it', async () => {
    // Given
    mockFindByHousehold.mockRejectedValueOnce(new Error('Saved households are unavailable.'));
    const user = userEvent.setup();
    const { navigation } = renderPage();
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(mockFindByHousehold).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(edit).toBeEnabled());

    // When
    await user.click(edit);

    // Then
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/us/build'));
    expect(mockFindByHousehold).toHaveBeenCalledTimes(2);
    expect(getDraftReform()?.population).toMatchObject({
      householdName: FOUND_SAVED_HOUSEHOLD_NAME,
      savedHouseholdId: FOUND_SAVED_HOUSEHOLD_ID,
    });
  });

  test('given the owner’s report kept only in this browser then Edit in Build alone is offered, with the report’s title for the household', async () => {
    // Given
    mockIsAccount = false;
    mockAccount = null;
    mockOwnRecord = {
      ...ownAccountRecord(),
      id: BROWSER_RECORD_ID,
      reformId: null,
      baselineReformId: null,
    };
    const user = userEvent.setup();
    renderPage(V2_HOUSEHOLD_REPORT_IDS.REPORT);
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toBeEnabled());

    // When
    await user.click(edit);

    // Then
    expect(
      screen.queryByRole('region', { name: 'Society-wide report section' })
    ).not.toBeInTheDocument();
    expect(mockFindByHousehold).not.toHaveBeenCalled();
    expect(getDraftReform()?.population).toEqual({
      scope: 'household',
      household: householdFromV2Item(STORED_HOUSEHOLD).toJSON(),
      householdName: HOUSEHOLD_REPORT_TITLE,
    });
    expect(getDraftReform()?.report).toMatchObject({
      id: BROWSER_RECORD_ID,
      link: V2_HOUSEHOLD_REPORT_IDS.REPORT,
    });
  });

  test('given the page is left while the owner’s saved household is read again then Build does not open, and the draft stays as it was', async () => {
    // Given
    let answerSecondRead: () => void = () => {};
    mockFindByHousehold.mockRejectedValueOnce(new Error('Saved households are unavailable.'));
    mockFindByHousehold.mockReturnValueOnce(
      new Promise((resolve) => {
        answerSecondRead = () =>
          resolve({
            id: FOUND_SAVED_HOUSEHOLD_ID,
            countryId: 'us',
            label: FOUND_SAVED_HOUSEHOLD_NAME,
            householdId: STORED_HOUSEHOLD.id,
            createdAt: '2026-12-20T10:00:00Z',
            updatedAt: '2026-12-20T10:00:00Z',
          });
      })
    );
    window.history.replaceState({}, '', `/us/report/${SAVED_REPORT_ID}`);
    const user = userEvent.setup();
    const { navigation, unmount } = renderPage();
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() => expect(edit).toBeEnabled());
    await user.click(edit);
    await waitFor(() => expect(mockFindByHousehold).toHaveBeenCalledTimes(2));

    // When
    unmount();
    window.history.pushState({}, '', '/us/reports');
    answerSecondRead();
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Then
    expect(navigation.push).not.toHaveBeenCalled();
    expect(getDraftReform()).toBeNull();
  });

  test('given the dynamic could not be read then a press reads it again, and the next opens Build with it', async () => {
    // Given
    mockWaitForReport.mockResolvedValue(
      reportWithSides({
        baseline_simulation: {
          ...householdReportItem().baseline_simulation!,
          dynamic_id: V2_DYNAMIC_ID,
        },
        reform_simulation: {
          ...householdReportItem().reform_simulation!,
          dynamic_id: V2_DYNAMIC_ID,
        },
      })
    );
    mockFetchDynamic.mockRejectedValue(new Error('Dynamics are unavailable.'));
    const user = userEvent.setup();
    const { navigation } = renderPage();
    const edit = await screen.findByRole('button', EDIT_IN_BUILD);
    await waitFor(() =>
      expect(edit).toHaveAttribute('title', expect.stringMatching(/dynamic could not be read/))
    );
    expect(edit).toBeEnabled();

    // When
    mockFetchDynamic.mockResolvedValue(v2DynamicItem());
    await user.click(edit);

    // Then
    await waitFor(() => expect(edit).not.toHaveAttribute('title'));
    expect(navigation.push).not.toHaveBeenCalled();

    // When
    await user.click(edit);

    // Then
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/us/build'));
    expect(getDraftReform()?.dynamics?.map((dynamic) => dynamic.path)).toEqual([
      US_INCOME_ELASTICITY,
    ]);
  });

  test('given two sides with different dynamics then Edit in Build is not offered', async () => {
    // Given
    mockWaitForReport.mockResolvedValue(
      reportWithSides({
        baseline_simulation: {
          ...householdReportItem().baseline_simulation!,
          dynamic_id: V2_DYNAMIC_ID,
        },
        reform_simulation: {
          ...householdReportItem().reform_simulation!,
          dynamic_id: OTHER_DYNAMIC_ID,
        },
      })
    );

    // When
    renderPage();

    // Then
    await screen.findByRole('region', { name: 'Society-wide report section' });
    expect(screen.queryByRole('button', EDIT_IN_BUILD)).not.toBeInTheDocument();
  });
});
