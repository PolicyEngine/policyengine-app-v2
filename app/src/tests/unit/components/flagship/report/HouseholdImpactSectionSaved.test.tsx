import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  V2HouseholdReportFailedError,
  type V2HouseholdReportRequest,
} from '@/api/v2HouseholdReports';
import SavedHouseholdPicker from '@/components/flagship/household/SavedHouseholdPicker';
import HouseholdImpactSection, {
  type ReportHouseholdsSource,
} from '@/components/flagship/report/household/HouseholdImpactSection';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { savedHouseholdKeys } from '@/hooks/useSavedHouseholds';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import { Household } from '@/models/Household';
import { store } from '@/store';
import {
  HOUSEHOLD_CHANGED_ELSEWHERE_MESSAGE,
  HOUSEHOLDS_CHANGED_ELSEWHERE,
} from '@/tests/fixtures/api/reportHouseholdStoreMocks';
import {
  FAMILY_LABEL,
  routeRequests,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_IDS,
  userHouseholdItem,
  V2_HOUSEHOLD_IDS,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  calculationOutput,
  V2_REFORM_POLICY_ID,
} from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import {
  HOUSEHOLD_COPY_REFUSED_MESSAGE,
  householdReportItem,
  runCalculationItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  createTestApiContext,
  errorResponse,
  itemResponse,
  listResponse,
  noContentResponse,
  pageResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import { COPY_DIALOG_TEXT } from '@/tests/fixtures/components/flagship/household/copyHouseholdIntoYearDialogMocks';
import { HOUSEHOLD_YEAR } from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import type {
  V2HouseholdCreateBody,
  V2HouseholdDocument,
  V2HouseholdEntityRecord,
} from '@/types/v2Households';
import type { UserReportHouseholdItem } from '@/types/v2User';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockStoreHousehold = vi.fn();
const mockFetchHousehold = vi.fn();
vi.mock('@/api/v2Households', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Households')>()),
  storeV2HouseholdBody: (...args: unknown[]) => mockStoreHousehold(...args),
  fetchV2Household: (...args: unknown[]) => mockFetchHousehold(...args),
}));
const mockCalculate = vi.fn();
vi.mock('@/api/v2HouseholdRunCalculations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdRunCalculations')>()),
  calculateV2HouseholdRunSides: (...args: unknown[]) => mockCalculate(...args),
}));
const mockSubmitReport = vi.fn();
const mockWaitForReport = vi.fn();
const mockRerunReport = vi.fn();
vi.mock('@/api/v2HouseholdReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdReports')>()),
  submitV2HouseholdReport: (...args: unknown[]) => mockSubmitReport(...args),
  waitForV2HouseholdReport: (...args: unknown[]) => mockWaitForReport(...args),
}));
vi.mock('@/api/v2ReportRuns', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2ReportRuns')>()),
  rerunV2HouseholdReport: (...args: unknown[]) => mockRerunReport(...args),
}));

// The client re-runs go through, with the reader's credential.
const REPORT_CLIENT = { name: 'report client' };
vi.mock('@/hooks/useV2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV2Reports')>()),
  useV2ReportClient: () => REPORT_CLIENT,
}));

// The tab counts each household it adds and removes: a test can run a step
// at that moment, so another answer is handled before the tab renders again.
const mockTrackHouseholdAdded = vi.fn();
const mockTrackHouseholdRemoved = vi.fn();
vi.mock('@/utils/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/analytics')>()),
  trackHouseholdAdded: (...args: unknown[]) => mockTrackHouseholdAdded(...args),
  trackHouseholdRemoved: (...args: unknown[]) => mockTrackHouseholdRemoved(...args),
}));

// Saving a calculated household to the user is tested on its own.
const mockSaveCalculatedHousehold = vi.fn();
vi.mock('@/hooks/useFlagshipHousehold', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipHousehold')>()),
  useSaveCalculatedHousehold: (household: unknown) => mockSaveCalculatedHousehold(household),
}));

/** The label of a saved household set up for the year after the report's. */
const NEXT_YEAR_LABEL = "Next year's family";
/** The year after the report's. */
const NEXT_YEAR = String(Number(HOUSEHOLD_YEAR) + 1);

/** The owner's saved households, which the picker lists: a test may change them. */
let offeredSavedHouseholds: () => unknown[] = () => [SAVED_FAMILY, savedNextYearFamily()];
vi.mock('@/hooks/useSavedHouseholds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSavedHouseholds')>()),
  useSavedHouseholds: () => ({
    available: true,
    savedHouseholds: offeredSavedHouseholds(),
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

// The household builder is tested on its own: here it only offers one change to the inputs.
vi.mock('@/components/household/HouseholdBuilderForm', () => ({
  default: ({
    onMaritalStatusChange,
  }: {
    onMaritalStatusChange: (status: 'single' | 'married') => void;
  }) => (
    <div aria-label="Household builder">
      <button type="button" onClick={() => onMaritalStatusChange('married')}>
        Married
      </button>
    </div>
  ),
}));
vi.mock('@/utils/HouseholdValidation', () => ({
  HouseholdValidation: { isReadyForSimulation: () => ({ isValid: true, errors: [] }) },
}));

/** The owner's saved economy report: the ID in the report page's URL. */
const USER_REPORT_ID = '11111111-1111-4111-8111-111111111111';
const LINKS_PATH = `/v2/user-reports/${USER_REPORT_ID}/households`;
/** Links between the saved report and a saved household. */
const LINK_IDS = {
  FAMILY: '33333333-3333-4333-8333-333333333333',
  NEXT_YEAR: '44444444-4444-4444-8444-444444444444',
  /** The next-year family's copy, edited and saved as a new saved household. */
  EDITED_COPY: '77777777-7777-4777-8777-777777777777',
} as const;
/** The saved households the tab creates for households built on it. */
const NEW_SAVED_HOUSEHOLD_IDS = [
  'efefefef-efef-4fef-8fef-efefefefefef',
  'fefefefe-fefe-4efe-8efe-fefefefefefe',
] as const;
/** A stored dynamic (`/v2/dynamics`) the economy report ran with. */
const V2_DYNAMIC_ID = 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3';
/** A new run of a household report on the tab, after its run failed. */
const RERUN_ID = 'd4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4';
/** The household report and run a link names after it was moved elsewhere. */
const MOVED_REPORT_ID = 'e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5';
const MOVED_RUN_ID = 'f6f6f6f6-f6f6-4f6f-8f6f-f6f6f6f6f6f6';
/**
 * A link's fields once a change made elsewhere has moved it to another
 * household (HOUSEHOLDS_CHANGED_ELSEWHERE.COPY) and that household's report.
 */
const MOVED_TO_ANOTHER_HOUSEHOLD = {
  household_id: HOUSEHOLDS_CHANGED_ELSEWHERE.COPY,
  report_id: MOVED_REPORT_ID,
  current_run_id: MOVED_RUN_ID,
} as const;

/** A promise the test settles itself, to hold a request open. */
function heldOpen() {
  let release: () => void = () => {};
  const opened = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { opened, release };
}

const US_COLLECTIONS = [
  ['household', 'households'],
  ['family', 'families'],
  ['tax_unit', 'tax_units'],
  ['spm_unit', 'spm_units'],
  ['marital_unit', 'marital_units'],
] as const;

/** A stored household as the simulation service calculates it, with its net income for the year. */
function calculatedSituation(document: V2HouseholdDocument, netIncome: number) {
  const groupsOf = document as unknown as Record<string, V2HouseholdEntityRecord[] | undefined>;
  const situation: Record<string, unknown> = {
    people: Object.fromEntries(document.people.map((person) => [person.id, person.values])),
  };
  for (const [collection, calculatedName] of US_COLLECTIONS) {
    situation[calculatedName] = Object.fromEntries(
      (groupsOf[collection] ?? []).map((group) => [
        group.id,
        {
          ...group.values,
          members: document.people
            .filter((person) => person.memberships[collection] === group.id)
            .map((person) => person.id),
          ...(collection === 'household'
            ? { household_net_income: { [HOUSEHOLD_YEAR]: netIncome } }
            : {}),
        },
      ])
    );
  }
  return situation;
}

/** One of the owner's saved households, set up for the year after the report's. */
function savedNextYearFamily() {
  return {
    ...SAVED_FAMILY,
    id: SAVED_HOUSEHOLD_IDS.RETIRED,
    label: NEXT_YEAR_LABEL,
    household: Household.starter('us', NEXT_YEAR).withBuilderMaritalStatus(NEXT_YEAR, 'married'),
  };
}

/** The copy dialog's text for a household of `householdYear` named `name`, in the report's year. */
const COPY_DIALOG = {
  TITLE: COPY_DIALOG_TEXT.TITLE(HOUSEHOLD_YEAR),
  BODY: (name: string, householdYear: string) =>
    COPY_DIALOG_TEXT.BODY(name, householdYear, HOUSEHOLD_YEAR),
  CONFIRM: COPY_DIALOG_TEXT.CONFIRM(HOUSEHOLD_YEAR),
} as const;

/** Opens "View impacts on a saved household" and picks the saved household whose name matches. */
async function pickSavedHousehold(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(
    await screen.findByRole('button', { name: 'View impacts on a saved household' })
  );
  await user.click(screen.getByRole('button', { name: new RegExp(name) }));
}

/** The household the report's run calculated: the one stored, or the one listed. */
let calculatedDocument: V2HouseholdDocument;

function reportHouseholdLink(
  overrides: Partial<UserReportHouseholdItem> = {}
): UserReportHouseholdItem {
  return {
    id: LINK_IDS.FAMILY,
    user_report_id: USER_REPORT_ID,
    user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY,
    year: Number(HOUSEHOLD_YEAR),
    report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
    current_run_id: V2_HOUSEHOLD_REPORT_IDS.RUN,
    household_id: STORED_V2_HOUSEHOLD_ID,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

/**
 * The owner's account, answering the routes given. Unless the routes say
 * otherwise, the owner's saved households are the family, whose name the
 * report's links take, and whose household is the one its link calculates
 * (so the link calculates no copy).
 */
function ownerAccount(routes: Parameters<typeof routeRequests>[1]) {
  const { fetchMock, context } = createTestApiContext('us');
  const requests = routeRequests(fetchMock, {
    'GET /v2/user-households': () =>
      pageResponse([userHouseholdItem({ household_id: STORED_V2_HOUSEHOLD_ID })]),
    ...routes,
  });
  const source: ReportHouseholdsSource = {
    dynamicId: V2_DYNAMIC_ID,
    owner: { account: context, userReportId: USER_REPORT_ID },
  };
  return { requests, source };
}

/**
 * The section on the owner's saved report. Returns `showWith`, which
 * renders it again with another source, as the report page does when a
 * re-run of the report has moved its households to new runs, and the
 * query client the section reads through.
 */
function renderSection(savedHouseholds: ReportHouseholdsSource) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // On an API v2 report's page, whose households calculate on API v2.
  const sectionWith = (source: ReportHouseholdsSource) => (
    <QueryClientProvider client={queryClient}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <HouseholdImpactSection
          countryId="us"
          year={HOUSEHOLD_YEAR}
          baselinePolicyId={String(store.getState().metadata.currentLawId)}
          reformPolicyId={V2_REFORM_POLICY_ID}
          savedHouseholds={source}
        />
      </ReportCalculationRoutesContext.Provider>
    </QueryClientProvider>
  );
  const view = render(sectionWith(savedHouseholds));
  return {
    showWith: (source: ReportHouseholdsSource) => view.rerender(sectionWith(source)),
    queryClient,
  };
}

/**
 * A saved household page's list of the reports that include the family,
 * already read: a change on the tab that adds the family to the report,
 * or takes it off, has the page read the list again.
 */
function familyPageReportList(queryClient: QueryClient) {
  const listKey = flagshipReportQueryKeys.includingHousehold(
    'account:owner',
    'us',
    SAVED_HOUSEHOLD_IDS.FAMILY
  );
  queryClient.setQueryData(listKey, []);
  return { readAgain: () => queryClient.getQueryState(listKey)?.isInvalidated };
}

/** The family's saved household as its own page has read it, and whether that page reads it again. */
function familyPageHousehold(queryClient: QueryClient) {
  const householdKey = savedHouseholdKeys.one('account:owner', 'us', SAVED_HOUSEHOLD_IDS.FAMILY);
  queryClient.setQueryData(householdKey, null);
  return { readAgain: () => queryClient.getQueryState(householdKey)?.isInvalidated };
}

const routeOf = (request: { method: string; path: string }) => `${request.method} ${request.path}`;

/** A re-run of the report that moved its household report from the links' run to a new one. */
const MOVED_TO_RERUN = {
  [V2_HOUSEHOLD_REPORT_IDS.REPORT]: { from: [V2_HOUSEHOLD_REPORT_IDS.RUN], to: RERUN_ID },
};

/** The next-year family's saved household, which names its own household, set up for its year. */
function savedNextYearItem(overrides: Parameters<typeof userHouseholdItem>[0] = {}) {
  return userHouseholdItem({
    id: SAVED_HOUSEHOLD_IDS.RETIRED,
    name: NEXT_YEAR_LABEL,
    household_id: V2_HOUSEHOLD_IDS.RETIRED,
    ...overrides,
  });
}

/**
 * The owner's report holding the next-year family in the report's year as
 * a copy (its link calculates the stored household, not the saved
 * household's own), and API v2's answers to saving an edit of it as a new
 * saved household.
 */
function copiedHouseholdRoutes(): Parameters<typeof routeRequests>[1] {
  return {
    [`GET ${LINKS_PATH}`]: () =>
      listResponse([
        reportHouseholdLink({
          id: LINK_IDS.NEXT_YEAR,
          user_household_id: SAVED_HOUSEHOLD_IDS.RETIRED,
        }),
      ]),
    'GET /v2/user-households': () => pageResponse([savedNextYearItem()]),
    'POST /v2/user-households': () =>
      itemResponse(
        userHouseholdItem({
          id: NEW_SAVED_HOUSEHOLD_IDS[0],
          name: NEXT_YEAR_LABEL,
          household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
        }),
        201
      ),
    [`POST ${LINKS_PATH}`]: () =>
      itemResponse(
        reportHouseholdLink({
          id: LINK_IDS.EDITED_COPY,
          user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0],
          household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
        }),
        201
      ),
    [`DELETE ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`]: () => noContentResponse(),
  };
}

/** Changes the open household's inputs and calculates them, stored as the edited household. */
async function editAndCalculate(user: ReturnType<typeof userEvent.setup>) {
  mockStoreHousehold.mockImplementationOnce(async (body: V2HouseholdCreateBody) => {
    calculatedDocument = body.household_data;
    return { ...storedV2Household('us', calculatedDocument), id: V2_HOUSEHOLD_IDS.EDITED_FAMILY };
  });
  await user.click(screen.getByRole('tab', { name: 'Inputs' }));
  await user.click(screen.getByRole('button', { name: 'Married' }));
  await user.click(screen.getByRole('button', { name: 'Calculate again' }));
}

/**
 * Saves an edit of the next-year family's copy, and removes the household
 * while the save is under way. The remove's DELETE of the copy's link
 * reaches API v2 first, so the save's DELETE of it finds it gone (404).
 * The answers to both DELETEs are held until the test gives them.
 */
async function removeWhileCopyEditIsSaved(user: ReturnType<typeof userEvent.setup>) {
  const newSavedHouseholdHeld = heldOpen();
  const removeAnswer = heldOpen();
  const saveAnswer = heldOpen();
  const routes = copiedHouseholdRoutes();
  const savedEdit = routes['POST /v2/user-households'];
  let copyLinkDeletes = 0;
  const { requests, source } = ownerAccount({
    ...routes,
    // Held until the remove is sent, so the remove's DELETE comes first.
    'POST /v2/user-households': (request) =>
      newSavedHouseholdHeld.opened.then(() => savedEdit(request)),
    [`DELETE ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`]: () => {
      copyLinkDeletes += 1;
      return copyLinkDeletes === 1
        ? removeAnswer.opened.then(() => noContentResponse())
        : saveAnswer.opened.then(() => errorResponse(404, 'Household on the report not found'));
    },
    [`DELETE ${LINKS_PATH}/${LINK_IDS.EDITED_COPY}`]: () => noContentResponse(),
  });
  renderSection(source);
  await screen.findByRole('region', { name: 'Household impact' });
  await editAndCalculate(user);
  await waitFor(() =>
    expect(requests.some((request) => routeOf(request) === 'POST /v2/user-households')).toBe(true)
  );
  await user.click(screen.getByRole('button', { name: `Remove ${NEXT_YEAR_LABEL}` }));
  await waitFor(() => expect(copyLinkDeletes).toBe(1));
  newSavedHouseholdHeld.release();
  await waitFor(() => expect(copyLinkDeletes).toBe(2));
  return { requests, answerRemove: removeAnswer.release, answerSave: saveAnswer.release };
}

const tabVariables = () => householdTabVariables('us', HOUSEHOLD_YEAR, store.getState().metadata);

describe('HouseholdImpactSection on a saved report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    offeredSavedHouseholds = () => [SAVED_FAMILY, savedNextYearFamily()];
    calculatedDocument = US_SINGLE_PARENT_V2_BODY.household_data;
    mockStoreHousehold.mockImplementation(async (body: V2HouseholdCreateBody) => {
      calculatedDocument = body.household_data;
      return storedV2Household('us', calculatedDocument);
    });
    mockFetchHousehold.mockImplementation(async () =>
      storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data)
    );
    mockSubmitReport.mockImplementation(async () => householdReportItem('pending'));
    mockWaitForReport.mockImplementation(async () => ({
      ...householdReportItem('succeeded'),
      result: {
        baseline: calculationOutput({ household: calculatedSituation(calculatedDocument, 12_000) }),
        reform: calculationOutput({ household: calculatedSituation(calculatedDocument, 13_000) }),
      },
    }));
    mockCalculate.mockImplementation(async () => ({
      baseline: runCalculationItem('baseline'),
      reform: runCalculationItem('reform'),
    }));
    // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
  });

  test("given the owner's saved report then its households in the report's year open with their names and their reports' runs, read rather than run again", async () => {
    // Given
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([
          reportHouseholdLink(),
          reportHouseholdLink({
            id: LINK_IDS.NEXT_YEAR,
            user_household_id: SAVED_HOUSEHOLD_IDS.RETIRED,
            year: Number(HOUSEHOLD_YEAR) + 1,
          }),
        ]),
      'GET /v2/user-households': () =>
        pageResponse([
          userHouseholdItem(),
          userHouseholdItem({ id: SAVED_HOUSEHOLD_IDS.RETIRED, name: NEXT_YEAR_LABEL }),
        ]),
    });

    // When
    renderSection(source);

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(screen.getByDisplayValue(FAMILY_LABEL)).toBeInTheDocument();
    expect(screen.queryByDisplayValue(NEXT_YEAR_LABEL)).not.toBeInTheDocument();
    expect(mockFetchHousehold).toHaveBeenCalledOnce();
    expect(mockFetchHousehold).toHaveBeenCalledWith('us', STORED_V2_HOUSEHOLD_ID);
    expect(mockWaitForReport).toHaveBeenCalledWith(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      V2_HOUSEHOLD_REPORT_IDS.RUN,
      expect.anything()
    );
    expect(mockStoreHousehold).not.toHaveBeenCalled();
    expect(mockSubmitReport).not.toHaveBeenCalled();
  });

  test('given the owner calculates a household built on the tab then a new saved household named with its title is added to the report, which creates its report', async () => {
    // Given
    const user = userEvent.setup();
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      'POST /v2/user-households': () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
      [`POST ${LINKS_PATH}`]: () =>
        itemResponse(reportHouseholdLink({ user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
    });
    renderSection(source);
    await user.click(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    const saves = requests.filter((request) => request.method === 'POST');
    expect(saves.map(routeOf)).toEqual(['POST /v2/user-households', `POST ${LINKS_PATH}`]);
    expect(saves[0].body).toEqual({
      country_id: 'us',
      household_id: STORED_V2_HOUSEHOLD_ID,
      name: 'Household 1',
    });
    expect(saves[1].query.country_id).toBe('us');
    // The tab's variable list is empty with the test store's metadata, and
    // an empty list is not sent.
    expect(tabVariables()).toEqual([]);
    expect(saves[1].body).toEqual({
      user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0],
      year: Number(HOUSEHOLD_YEAR),
    });
    expect(mockSubmitReport).not.toHaveBeenCalled();
    expect(mockSaveCalculatedHousehold).toHaveBeenLastCalledWith({
      countryId: 'us',
      household: undefined,
    });
  });

  test('given two households built alike then each is a saved household of its own', async () => {
    // Given
    const user = userEvent.setup();
    let savedCount = 0;
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      'POST /v2/user-households': () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[savedCount++] }), 201),
      [`POST ${LINKS_PATH}`]: (request) =>
        itemResponse(
          reportHouseholdLink({
            id: request.body.user_household_id,
            user_household_id: request.body.user_household_id,
          }),
          201
        ),
    });
    renderSection(source);
    await user.click(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    );
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('region', { name: 'Household impact' });

    // When
    await user.click(screen.getByRole('button', { name: 'Add another household' }));
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // Then
    await waitFor(() =>
      expect(requests.filter((request) => routeOf(request) === `POST ${LINKS_PATH}`)).toHaveLength(
        2
      )
    );
    const created = requests.filter((request) => routeOf(request) === 'POST /v2/user-households');
    expect(created.map((request) => request.body.name)).toEqual(['Household 1', 'Household 2']);
    expect(created.map((request) => request.body.household_id)).toEqual([
      STORED_V2_HOUSEHOLD_ID,
      STORED_V2_HOUSEHOLD_ID,
    ]);
  });

  test("given the owner renames a household on the report then its saved household's name changes", async () => {
    // Given
    const user = userEvent.setup();
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ name: 'The Smiths' })),
    });
    renderSection(source);
    const nameInput = await screen.findByDisplayValue(FAMILY_LABEL);

    // When
    await user.clear(nameInput);
    await user.type(nameInput, 'The Smiths{Enter}');

    // Then
    await waitFor(() =>
      expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
        name: 'The Smiths',
      })
    );
  });

  test('given the owner removes a household then it leaves the report and the saved household stays', async () => {
    // Given
    const user = userEvent.setup();
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`]: () => noContentResponse(),
    });
    renderSection(source);
    await screen.findByDisplayValue(FAMILY_LABEL);

    // When
    await user.click(screen.getByRole('button', { name: `Remove ${FAMILY_LABEL}` }));

    // Then
    expect(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    ).toBeInTheDocument();
    expect(requests.filter((request) => request.method !== 'GET').map(routeOf)).toEqual([
      `DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`,
    ]);
  });

  test("given the owner removes a household then its saved household's page reads its reports again", async () => {
    // Given
    const user = userEvent.setup();
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`]: () => noContentResponse(),
    });
    const { queryClient } = renderSection(source);
    const familyPage = familyPageReportList(queryClient);
    await screen.findByDisplayValue(FAMILY_LABEL);

    // When
    await user.click(screen.getByRole('button', { name: `Remove ${FAMILY_LABEL}` }));

    // Then
    await waitFor(() => expect(familyPage.readAgain()).toBe(true));
  });

  test("given a remove that fails then its saved household's page reads its reports again", async () => {
    // Given: API v2 may have deleted the link before its answer failed
    const user = userEvent.setup();
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`]: () =>
        errorResponse(503, 'The database is unavailable.'),
    });
    const { queryClient } = renderSection(source);
    const familyPage = familyPageReportList(queryClient);
    await screen.findByDisplayValue(FAMILY_LABEL);

    // When
    await user.click(screen.getByRole('button', { name: `Remove ${FAMILY_LABEL}` }));

    // Then
    await waitFor(() => expect(familyPage.readAgain()).toBe(true));
  });

  test('given the owner adds one of their saved households then its page reads its reports again', async () => {
    // Given
    const user = userEvent.setup();
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      [`POST ${LINKS_PATH}`]: () => itemResponse(reportHouseholdLink(), 201),
    });
    const { queryClient } = renderSection({ ...source, SavedHouseholdPicker });
    const familyPage = familyPageReportList(queryClient);

    // When
    await user.click(
      await screen.findByRole('button', { name: 'View impacts on a saved household' })
    );
    await user.click(screen.getByRole('button', { name: new RegExp(FAMILY_LABEL) }));

    // Then
    expect(await screen.findByDisplayValue(FAMILY_LABEL)).toBeInTheDocument();
    await waitFor(() => expect(familyPage.readAgain()).toBe(true));
  });

  test('given an add of one of their saved households that fails then its page reads its reports again', async () => {
    // Given: API v2 may have stored the link before its answer failed
    const user = userEvent.setup();
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      [`POST ${LINKS_PATH}`]: () => errorResponse(503, 'The database is unavailable.'),
    });
    const { queryClient } = renderSection({ ...source, SavedHouseholdPicker });
    const familyPage = familyPageReportList(queryClient);

    // When
    await user.click(
      await screen.findByRole('button', { name: 'View impacts on a saved household' })
    );
    await user.click(screen.getByRole('button', { name: new RegExp(FAMILY_LABEL) }));

    // Then
    await waitFor(() => expect(familyPage.readAgain()).toBe(true));
  });

  test('given the owner calculates a household built on the tab then the saved household pages read their reports again', async () => {
    // Given: its first calculation saves it as a new saved household on the report
    const user = userEvent.setup();
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      'POST /v2/user-households': () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
      [`POST ${LINKS_PATH}`]: () =>
        itemResponse(reportHouseholdLink({ user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
    });
    const { queryClient } = renderSection(source);
    const familyPage = familyPageReportList(queryClient);
    await user.click(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    await waitFor(() => expect(familyPage.readAgain()).toBe(true));
  });

  test("given the owner adds one of their saved households set up for the report's year then it is added in the report's year at once and opens with its name", async () => {
    // Given
    const user = userEvent.setup();
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      [`POST ${LINKS_PATH}`]: () => itemResponse(reportHouseholdLink(), 201),
    });
    // The page on API v2 gives the tab the picker.
    renderSection({ ...source, SavedHouseholdPicker });

    // When
    await user.click(
      await screen.findByRole('button', { name: 'View impacts on a saved household' })
    );
    // Saved households of every year are offered.
    expect(screen.getByRole('button', { name: new RegExp(NEXT_YEAR_LABEL) })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: new RegExp(FAMILY_LABEL) }));

    // Then
    expect(await screen.findByDisplayValue(FAMILY_LABEL)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // No variables: the tab's list is empty with the test store's metadata.
    expect(requests.find((request) => request.method === 'POST')?.body).toEqual({
      user_household_id: SAVED_HOUSEHOLD_IDS.FAMILY,
      year: Number(HOUSEHOLD_YEAR),
    });
    expect(requests.some((request) => routeOf(request) === 'POST /v2/user-households')).toBe(false);
  });

  test('given the owner picks a saved household set up for another year then a dialog asks before a copy is added, and nothing is linked yet', async () => {
    // Given
    const user = userEvent.setup();
    const { requests, source } = ownerAccount({ [`GET ${LINKS_PATH}`]: () => listResponse([]) });
    renderSection({ ...source, SavedHouseholdPicker });

    // When
    await pickSavedHousehold(user, NEXT_YEAR_LABEL);

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG.TITLE })
    ).toHaveAccessibleDescription(COPY_DIALOG.BODY(NEXT_YEAR_LABEL, NEXT_YEAR));
    expect(screen.queryByRole('list', { name: 'Saved households' })).not.toBeInTheDocument();
    expect(requests.some((request) => request.method === 'POST')).toBe(false);
  });

  test('given a saved household without a name set up for another year then the dialog names it as the picker does', async () => {
    // Given
    const user = userEvent.setup();
    offeredSavedHouseholds = () => [{ ...savedNextYearFamily(), label: null }];
    const { source } = ownerAccount({ [`GET ${LINKS_PATH}`]: () => listResponse([]) });
    renderSection({ ...source, SavedHouseholdPicker });

    // When
    await pickSavedHousehold(user, 'Untitled household');

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG.TITLE })
    ).toHaveAccessibleDescription(COPY_DIALOG.BODY('Untitled household', NEXT_YEAR));
  });

  test('given the owner cancels the copy then nothing is linked or added', async () => {
    // Given
    const user = userEvent.setup();
    const { requests, source } = ownerAccount({ [`GET ${LINKS_PATH}`]: () => listResponse([]) });
    renderSection({ ...source, SavedHouseholdPicker });
    await pickSavedHousehold(user, NEXT_YEAR_LABEL);
    const dialog = await screen.findByRole('dialog', { name: COPY_DIALOG.TITLE });

    // When
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    // Then
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(requests.some((request) => request.method === 'POST')).toBe(false);
    expect(screen.queryByDisplayValue(NEXT_YEAR_LABEL)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create and simulate a new household' })
    ).toBeInTheDocument();
  });

  test('given the owner confirms the copy then the household is linked with copy_into_year and opens with its name', async () => {
    // Given: the link is held until the dialog is checked
    const user = userEvent.setup();
    const held = heldOpen();
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      [`POST ${LINKS_PATH}`]: () =>
        held.opened.then(() =>
          itemResponse(
            reportHouseholdLink({
              id: LINK_IDS.NEXT_YEAR,
              user_household_id: SAVED_HOUSEHOLD_IDS.RETIRED,
            }),
            201
          )
        ),
      [`GET /v2/user-households/${SAVED_HOUSEHOLD_IDS.RETIRED}`]: () =>
        itemResponse(savedNextYearItem()),
    });
    renderSection({ ...source, SavedHouseholdPicker });
    await pickSavedHousehold(user, NEXT_YEAR_LABEL);
    await screen.findByRole('dialog', { name: COPY_DIALOG.TITLE });

    // When
    await user.click(screen.getByRole('button', { name: COPY_DIALOG.CONFIRM }));

    // Then: the dialog waits for the link, which confirms the copy
    expect(screen.getByRole('button', { name: COPY_DIALOG.CONFIRM })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    held.release();
    expect(await screen.findByDisplayValue(NEXT_YEAR_LABEL)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // No variables: the tab's list is empty with the test store's metadata.
    expect(
      requests.filter((request) => request.method === 'POST').map((request) => request.body)
    ).toEqual([
      {
        user_household_id: SAVED_HOUSEHOLD_IDS.RETIRED,
        year: Number(HOUSEHOLD_YEAR),
        copy_into_year: true,
      },
    ]);
  });

  test("given API v2 refuses the copy after it is confirmed then the tab shows API v2's reason and adds nothing", async () => {
    // Given
    const user = userEvent.setup();
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      [`POST ${LINKS_PATH}`]: () => errorResponse(422, HOUSEHOLD_COPY_REFUSED_MESSAGE),
    });
    renderSection({ ...source, SavedHouseholdPicker });
    await pickSavedHousehold(user, NEXT_YEAR_LABEL);
    await screen.findByRole('dialog', { name: COPY_DIALOG.TITLE });

    // When
    await user.click(screen.getByRole('button', { name: COPY_DIALOG.CONFIRM }));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      `The change was not saved: ${HOUSEHOLD_COPY_REFUSED_MESSAGE}`
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByDisplayValue(NEXT_YEAR_LABEL)).not.toBeInTheDocument();
  });

  test('given the owner edits a household added as a copy from another year and calculates it then it is saved as a new saved household under the same name in place of the copy, and the original saved household is not changed', async () => {
    // Given
    const user = userEvent.setup();
    const { requests, source } = ownerAccount(copiedHouseholdRoutes());
    renderSection(source);
    await screen.findByRole('region', { name: 'Household impact' });

    // When
    await editAndCalculate(user);

    // Then: nothing is sent to the original saved household
    await waitFor(() =>
      expect(requests.map(routeOf)).toContain(`DELETE ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`)
    );
    const changes = requests.filter((request) => request.method !== 'GET');
    expect(changes.map(routeOf)).toEqual([
      'POST /v2/user-households',
      `POST ${LINKS_PATH}`,
      `DELETE ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`,
    ]);
    expect(changes[0].body).toEqual({
      country_id: 'us',
      household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
      name: NEXT_YEAR_LABEL,
    });
    // No variables: the tab's list is empty with the test store's metadata.
    expect(changes[1].body).toEqual({
      user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0],
      year: Number(HOUSEHOLD_YEAR),
    });
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(screen.getByDisplayValue(NEXT_YEAR_LABEL)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('given the owner renames a household added as a copy and then edits it then the new saved household takes the new name', async () => {
    // Given: the rename goes to the saved household the copy was made from
    const user = userEvent.setup();
    const { requests, source } = ownerAccount({
      ...copiedHouseholdRoutes(),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.RETIRED}`]: () =>
        itemResponse(savedNextYearItem({ name: 'The Smiths' })),
    });
    renderSection(source);
    await screen.findByRole('region', { name: 'Household impact' });
    const nameInput = screen.getByDisplayValue(NEXT_YEAR_LABEL);
    await user.clear(nameInput);
    await user.type(nameInput, 'The Smiths{Enter}');
    await waitFor(() => expect(requests.some((request) => request.method === 'PATCH')).toBe(true));

    // When
    await editAndCalculate(user);

    // Then
    await waitFor(() =>
      expect(
        requests.find((request) => routeOf(request) === 'POST /v2/user-households')?.body
      ).toEqual({
        country_id: 'us',
        household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
        name: 'The Smiths',
      })
    );
  });

  test("given the copy's link cannot be deleted after its edit is saved then the tab keeps the edited household and says the report still lists the copy", async () => {
    // Given
    const user = userEvent.setup();
    const { source } = ownerAccount({
      ...copiedHouseholdRoutes(),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`]: () =>
        errorResponse(503, 'The database is unavailable.'),
    });
    renderSection(source);
    await screen.findByRole('region', { name: 'Household impact' });

    // When
    await editAndCalculate(user);

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^The edited household was saved, but the copy it replaces could not be taken off the report, so the report lists both when it next opens: The database is unavailable\.$/
    );
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(screen.getByDisplayValue(NEXT_YEAR_LABEL)).toBeInTheDocument();
  });

  test('given the owner removes a household added as a copy while its edit is being saved then the new link is deleted once it exists', async () => {
    // Given: the new saved household is held until the household is removed
    const user = userEvent.setup();
    const held = heldOpen();
    const routes = copiedHouseholdRoutes();
    const savedEdit = routes['POST /v2/user-households'];
    const { requests, source } = ownerAccount({
      ...routes,
      'POST /v2/user-households': (request) => held.opened.then(() => savedEdit(request)),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.EDITED_COPY}`]: () => noContentResponse(),
    });
    renderSection(source);
    await screen.findByRole('region', { name: 'Household impact' });
    await editAndCalculate(user);
    await waitFor(() =>
      expect(requests.some((request) => routeOf(request) === 'POST /v2/user-households')).toBe(true)
    );

    // When
    await user.click(screen.getByRole('button', { name: `Remove ${NEXT_YEAR_LABEL}` }));
    held.release();

    // Then
    await waitFor(() =>
      expect(requests.map(routeOf)).toContain(`DELETE ${LINKS_PATH}/${LINK_IDS.EDITED_COPY}`)
    );
  });

  test('given the owner renames a household added as a copy while its edit is being saved then the new saved household takes the new name once saved', async () => {
    // Given: the new saved household is held until the household is renamed
    const user = userEvent.setup();
    const held = heldOpen();
    const routes = copiedHouseholdRoutes();
    const savedEdit = routes['POST /v2/user-households'];
    const { requests, source } = ownerAccount({
      ...routes,
      'POST /v2/user-households': (request) => held.opened.then(() => savedEdit(request)),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.RETIRED}`]: () =>
        itemResponse(savedNextYearItem({ name: 'The Smiths' })),
      [`PATCH /v2/user-households/${NEW_SAVED_HOUSEHOLD_IDS[0]}`]: () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0], name: 'The Smiths' })),
    });
    renderSection(source);
    await screen.findByRole('region', { name: 'Household impact' });
    await editAndCalculate(user);
    await waitFor(() =>
      expect(requests.some((request) => routeOf(request) === 'POST /v2/user-households')).toBe(true)
    );

    // When
    const nameInput = screen.getByDisplayValue(NEXT_YEAR_LABEL);
    await user.clear(nameInput);
    await user.type(nameInput, 'The Smiths{Enter}');
    held.release();

    // Then
    await waitFor(() =>
      expect(
        requests.find(
          (request) =>
            routeOf(request) === `PATCH /v2/user-households/${NEW_SAVED_HOUSEHOLD_IDS[0]}`
        )?.body
      ).toEqual({ name: 'The Smiths' })
    );
  });

  test("given a household added as a copy whose read failed and whose link was then moved elsewhere to another household then Try again sends nothing, shows no other household's results, and asks the owner to reopen the report", async () => {
    // Given: reading the copy's run failed, though the run itself did not
    const user = userEvent.setup();
    mockWaitForReport.mockRejectedValueOnce(new Error('Internal server error'));
    let editedElsewhere = false;
    const { requests, source } = ownerAccount({
      ...copiedHouseholdRoutes(),
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([
          reportHouseholdLink({
            id: LINK_IDS.NEXT_YEAR,
            user_household_id: SAVED_HOUSEHOLD_IDS.RETIRED,
            ...(editedElsewhere ? MOVED_TO_ANOTHER_HOUSEHOLD : {}),
          }),
        ]),
      'GET /v2/user-households': () =>
        pageResponse([
          savedNextYearItem(
            editedElsewhere ? { household_id: HOUSEHOLDS_CHANGED_ELSEWHERE.SAVED } : {}
          ),
        ]),
    });
    renderSection(source);
    const retry = await screen.findByRole('button', { name: 'Try again' });

    // When: the next-year family is edited elsewhere, so API v2 moves the
    // link to the edited household's copy into the report's year and that
    // copy's household report; then Try again
    editedElsewhere = true;
    await user.click(retry);

    // Then
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(HOUSEHOLD_CHANGED_ELSEWHERE_MESSAGE)
    );
    expect(requests.filter((request) => request.method !== 'GET')).toEqual([]);
    expect(mockWaitForReport).not.toHaveBeenCalledWith(
      'us',
      MOVED_REPORT_ID,
      MOVED_RUN_ID,
      expect.anything()
    );
    expect(screen.queryByRole('region', { name: 'Household impact' })).not.toBeInTheDocument();
    expect(screen.getByDisplayValue(NEXT_YEAR_LABEL)).toBeInTheDocument();
  });

  test("given a household on the report whose run failed and whose saved household was then moved into another year elsewhere then Try again sends nothing, runs nothing again, shows no other household's results, and asks the owner to reopen the report", async () => {
    // Given
    const user = userEvent.setup();
    mockWaitForReport.mockRejectedValueOnce(
      new V2HouseholdReportFailedError('The household function failed.')
    );
    let movedElsewhere = false;
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([reportHouseholdLink(movedElsewhere ? MOVED_TO_ANOTHER_HOUSEHOLD : {})]),
      'GET /v2/user-households': () =>
        pageResponse([
          userHouseholdItem({
            household_id: movedElsewhere
              ? HOUSEHOLDS_CHANGED_ELSEWHERE.SAVED
              : STORED_V2_HOUSEHOLD_ID,
          }),
        ]),
    });
    renderSection(source);
    const retry = await screen.findByRole('button', { name: 'Try again' });

    // When: the family's saved household is moved into another year
    // elsewhere, so API v2 moves its link to that household's copy into the
    // report's year; then Try again
    movedElsewhere = true;
    await user.click(retry);

    // Then
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(HOUSEHOLD_CHANGED_ELSEWHERE_MESSAGE)
    );
    expect(requests.filter((request) => request.method !== 'GET')).toEqual([]);
    expect(mockRerunReport).not.toHaveBeenCalled();
    expect(mockWaitForReport).not.toHaveBeenCalledWith(
      'us',
      MOVED_REPORT_ID,
      MOVED_RUN_ID,
      expect.anything()
    );
    expect(screen.queryByRole('region', { name: 'Household impact' })).not.toBeInTheDocument();
    expect(screen.getByDisplayValue(FAMILY_LABEL)).toBeInTheDocument();
  });

  test('given the owner edits a household on the report that is not a copy then its saved household is pointed at the edited household, with no new saved household', async () => {
    // Given: API v2 moves the family's link when its saved household is pointed elsewhere
    const user = userEvent.setup();
    let familyHouseholdId: string = STORED_V2_HOUSEHOLD_ID;
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([reportHouseholdLink({ household_id: familyHouseholdId })]),
      'GET /v2/user-households': () =>
        pageResponse([userHouseholdItem({ household_id: familyHouseholdId })]),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: (request) => {
        familyHouseholdId = request.body.household_id;
        return itemResponse(userHouseholdItem({ household_id: familyHouseholdId }));
      },
    });
    renderSection(source);
    await screen.findByRole('region', { name: 'Household impact' });

    // When
    await editAndCalculate(user);

    // Then
    await waitFor(() => expect(familyHouseholdId).toBe(V2_HOUSEHOLD_IDS.EDITED_FAMILY));
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(requests.filter((request) => request.method !== 'GET').map(routeOf)).toEqual([
      `PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`,
    ]);
    expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
    });
  });

  test("given the owner edits a household on the report then its saved household's page reads the household's inputs again", async () => {
    // Given: API v2 points the family's saved household at the edit
    const user = userEvent.setup();
    let familyHouseholdId: string = STORED_V2_HOUSEHOLD_ID;
    let pointed = false;
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () =>
        listResponse([reportHouseholdLink({ household_id: familyHouseholdId })]),
      'GET /v2/user-households': () =>
        pageResponse([userHouseholdItem({ household_id: familyHouseholdId })]),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: (request) => {
        pointed = true;
        familyHouseholdId = request.body.household_id;
        return itemResponse(userHouseholdItem({ household_id: familyHouseholdId }));
      },
    });
    const { queryClient } = renderSection(source);
    const familyPage = familyPageHousehold(queryClient);
    await screen.findByRole('region', { name: 'Household impact' });

    // When
    await editAndCalculate(user);

    // Then
    await waitFor(() => expect(pointed).toBe(true));
    await waitFor(() => expect(familyPage.readAgain()).toBe(true));
  });

  test("given the owner edits a household on the report and the read after its save fails then its saved household's page reads its reports again", async () => {
    // Given: API v2 points the family's saved household at the edit, then
    // the read of the report's households after it fails
    const user = userEvent.setup();
    let familyHouseholdId: string = STORED_V2_HOUSEHOLD_ID;
    let pointed = false;
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () =>
        pointed
          ? errorResponse(503, 'The database is unavailable.')
          : listResponse([reportHouseholdLink({ household_id: familyHouseholdId })]),
      'GET /v2/user-households': () =>
        pageResponse([userHouseholdItem({ household_id: familyHouseholdId })]),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: (request) => {
        pointed = true;
        familyHouseholdId = request.body.household_id;
        return itemResponse(userHouseholdItem({ household_id: familyHouseholdId }));
      },
    });
    const { queryClient } = renderSection(source);
    const familyPage = familyPageReportList(queryClient);
    await screen.findByRole('region', { name: 'Household impact' });

    // When
    await editAndCalculate(user);

    // Then
    await waitFor(() => expect(pointed).toBe(true));
    await waitFor(() => expect(familyPage.readAgain()).toBe(true));
  });

  test("given a copy whose saved household has no name then its edit is saved under the tab's title", async () => {
    // Given
    const user = userEvent.setup();
    const { requests, source } = ownerAccount({
      ...copiedHouseholdRoutes(),
      'GET /v2/user-households': () => pageResponse([savedNextYearItem({ name: null })]),
    });
    renderSection(source);
    await screen.findByDisplayValue('Household 1');

    // When
    await editAndCalculate(user);

    // Then
    await waitFor(() =>
      expect(
        requests.find((request) => routeOf(request) === 'POST /v2/user-households')?.body
      ).toEqual({
        country_id: 'us',
        household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
        name: 'Household 1',
      })
    );
  });

  test('given the owner removes a household added as a copy while its edit is being saved and the remove is answered last then the new link leaves the report too', async () => {
    // Given: the remove's DELETE of the copy's link reaches API v2 first, but
    // is answered after the save's DELETE, which finds the link gone
    const user = userEvent.setup();
    const heldSave = heldOpen();
    const heldRemove = heldOpen();
    const routes = copiedHouseholdRoutes();
    const savedEdit = routes['POST /v2/user-households'];
    let copyLinkDeletes = 0;
    const { requests, source } = ownerAccount({
      ...routes,
      'POST /v2/user-households': (request) => heldSave.opened.then(() => savedEdit(request)),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`]: () => {
        copyLinkDeletes += 1;
        return copyLinkDeletes === 1
          ? heldRemove.opened.then(() => noContentResponse())
          : errorResponse(404, 'Household on the report not found');
      },
      [`DELETE ${LINKS_PATH}/${LINK_IDS.EDITED_COPY}`]: () => noContentResponse(),
    });
    renderSection(source);
    await screen.findByRole('region', { name: 'Household impact' });
    await editAndCalculate(user);
    await waitFor(() =>
      expect(requests.some((request) => routeOf(request) === 'POST /v2/user-households')).toBe(true)
    );

    // When: the remove is clicked, the save finishes, then the remove is answered
    await user.click(screen.getByRole('button', { name: `Remove ${NEXT_YEAR_LABEL}` }));
    await waitFor(() => expect(copyLinkDeletes).toBe(1));
    heldSave.release();
    await waitFor(() => expect(copyLinkDeletes).toBe(2));
    await waitFor(() => expect(mockWaitForReport).toHaveBeenCalledTimes(2));
    heldRemove.release();

    // Then
    await waitFor(() =>
      expect(requests.map(routeOf)).toContain(`DELETE ${LINKS_PATH}/${LINK_IDS.EDITED_COPY}`)
    );
    await waitFor(() =>
      expect(screen.queryByDisplayValue(NEXT_YEAR_LABEL)).not.toBeInTheDocument()
    );
  });

  test("given the owner removes a household added as a copy while its edit is being saved and both answers arrive together with the save's handled first then the new link leaves the report too", async () => {
    // Given
    const user = userEvent.setup();
    const { requests, answerRemove, answerSave } = await removeWhileCopyEditIsSaved(user);
    const readReport = mockWaitForReport.getMockImplementation()!;

    // When: the save's answer is handled, and the remove's arrives as the
    // tab reads the new link's run, before the tab renders again
    mockWaitForReport.mockImplementationOnce((...args: unknown[]) => {
      answerRemove();
      return readReport(...args);
    });
    answerSave();

    // Then
    await waitFor(() =>
      expect(requests.map(routeOf)).toContain(`DELETE ${LINKS_PATH}/${LINK_IDS.EDITED_COPY}`)
    );
    await waitFor(() =>
      expect(screen.queryByDisplayValue(NEXT_YEAR_LABEL)).not.toBeInTheDocument()
    );
  });

  test("given the owner removes a household added as a copy while its edit is being saved and both answers arrive together with the remove's handled first then the new link leaves the report too", async () => {
    // Given
    const user = userEvent.setup();
    const { requests, answerRemove, answerSave } = await removeWhileCopyEditIsSaved(user);

    // When: the remove's answer is handled, and the save's arrives as the
    // tab takes the household off, before the tab renders again
    mockTrackHouseholdRemoved.mockImplementationOnce(() => answerSave());
    answerRemove();

    // Then
    await waitFor(() =>
      expect(requests.map(routeOf)).toContain(`DELETE ${LINKS_PATH}/${LINK_IDS.EDITED_COPY}`)
    );
    await waitFor(() =>
      expect(screen.queryByDisplayValue(NEXT_YEAR_LABEL)).not.toBeInTheDocument()
    );
  });

  test('given the owner removes a household and adds a saved household and both answers arrive together with the add handled first then the added household stays on the tab and opens', async () => {
    // Given: the next-year family's copy is on the report; its remove and
    // the family's add are each held until the test answers them
    const user = userEvent.setup();
    const removeAnswer = heldOpen();
    const addAnswer = heldOpen();
    const { requests, source } = ownerAccount({
      ...copiedHouseholdRoutes(),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`]: () =>
        removeAnswer.opened.then(() => noContentResponse()),
      [`POST ${LINKS_PATH}`]: () =>
        addAnswer.opened.then(() => itemResponse(reportHouseholdLink(), 201)),
    });
    renderSection({ ...source, SavedHouseholdPicker });
    await screen.findByDisplayValue(NEXT_YEAR_LABEL);
    await user.click(screen.getByRole('button', { name: `Remove ${NEXT_YEAR_LABEL}` }));
    await pickSavedHousehold(user, FAMILY_LABEL);
    await waitFor(() => expect(requests.map(routeOf)).toContain(`POST ${LINKS_PATH}`));

    // When: the add's answer is handled, and the remove's arrives as the tab
    // adds the household, before the tab renders again
    mockTrackHouseholdAdded.mockImplementationOnce(() => removeAnswer.release());
    addAnswer.release();

    // Then
    expect(await screen.findByRole('region', { name: FAMILY_LABEL })).toBeInTheDocument();
    expect(screen.queryByDisplayValue(NEXT_YEAR_LABEL)).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method !== 'GET').map(routeOf)).toEqual([
      `DELETE ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`,
      `POST ${LINKS_PATH}`,
    ]);
  });

  test('given a household added as a copy whose run failed and whose link was moved elsewhere to a new household report of the same household then Try again runs again the household report the link names now', async () => {
    // Given: the copy's run failed; meanwhile its link was moved elsewhere
    // to a new household report, still of the copy's household
    const user = userEvent.setup();
    mockWaitForReport.mockRejectedValueOnce(
      new V2HouseholdReportFailedError('The household function failed.')
    );
    mockRerunReport.mockImplementation(async () => {
      const report = householdReportItem('pending');
      return { ...report, run: { ...report.run!, id: RERUN_ID } };
    });
    const movedLink = (runId: string) =>
      reportHouseholdLink({
        id: LINK_IDS.NEXT_YEAR,
        user_household_id: SAVED_HOUSEHOLD_IDS.RETIRED,
        report_id: MOVED_REPORT_ID,
        current_run_id: runId,
      });
    let linkReads = 0;
    const { requests, source } = ownerAccount({
      ...copiedHouseholdRoutes(),
      [`GET ${LINKS_PATH}`]: () => {
        linkReads += 1;
        return listResponse([
          linkReads === 1
            ? reportHouseholdLink({
                id: LINK_IDS.NEXT_YEAR,
                user_household_id: SAVED_HOUSEHOLD_IDS.RETIRED,
              })
            : movedLink(MOVED_RUN_ID),
        ]);
      },
      [`PATCH ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`]: () => itemResponse(movedLink(RERUN_ID)),
    });
    renderSection(source);
    const retry = await screen.findByRole('button', { name: 'Try again' });

    // When
    await user.click(retry);

    // Then
    await waitFor(() =>
      expect(mockRerunReport).toHaveBeenCalledWith(
        'us',
        MOVED_REPORT_ID,
        { variables: tabVariables() },
        REPORT_CLIENT
      )
    );
    await waitFor(() =>
      expect(requests.filter((request) => request.method !== 'GET').map(routeOf)).toEqual([
        `PATCH ${LINKS_PATH}/${LINK_IDS.NEXT_YEAR}`,
      ])
    );
  });

  test('given a household on the report whose run failed then Try again runs its household report again and the link shows the new run', async () => {
    // Given: the link's run failed
    const user = userEvent.setup();
    mockWaitForReport.mockRejectedValueOnce(
      new V2HouseholdReportFailedError('The household function failed.')
    );
    mockRerunReport.mockImplementation(async () => {
      const report = householdReportItem('pending');
      return { ...report, run: { ...report.run!, id: RERUN_ID } };
    });
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
      [`PATCH ${LINKS_PATH}/${LINK_IDS.FAMILY}`]: () =>
        itemResponse(reportHouseholdLink({ current_run_id: RERUN_ID })),
    });
    renderSection(source);
    const retry = await screen.findByRole('button', { name: 'Try again' });

    // When
    await user.click(retry);

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockRerunReport).toHaveBeenCalledWith(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      { variables: tabVariables() },
      REPORT_CLIENT
    );
    expect(
      requests.find((request) => routeOf(request) === `PATCH ${LINKS_PATH}/${LINK_IDS.FAMILY}`)
        ?.body
    ).toEqual({ current_run_id: RERUN_ID });
    expect(mockWaitForReport).toHaveBeenLastCalledWith(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      RERUN_ID,
      expect.anything()
    );
  });

  test('given a re-run of the report moved a listed household to a new run then it shows that run, and a household built on the tab and not yet calculated stays', async () => {
    // Given: the listed household open, and a new one added but not calculated
    const user = userEvent.setup();
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
    });
    const { showWith } = renderSection(source);
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add another household' }));
    expect(screen.getByDisplayValue('Household 2')).toBeInTheDocument();

    // When
    showWith({ ...source, movedRuns: MOVED_TO_RERUN });

    // Then
    await waitFor(() =>
      expect(mockWaitForReport).toHaveBeenLastCalledWith(
        'us',
        V2_HOUSEHOLD_REPORT_IDS.REPORT,
        RERUN_ID,
        expect.anything()
      )
    );
    expect(screen.getByDisplayValue('Household 2')).toBeInTheDocument();
    expect(mockSubmitReport).not.toHaveBeenCalled();
    expect(mockRerunReport).not.toHaveBeenCalled();
  });

  test('given a household calculated on the tab whose run failed then a re-run of the report that moved its link shows the new run', async () => {
    // Given: the household's first run failed
    const user = userEvent.setup();
    const succeededRead = mockWaitForReport.getMockImplementation()!;
    mockWaitForReport.mockImplementation(
      async (countryId: string, reportId: string, runId: string, options: unknown) => {
        if (runId === RERUN_ID) {
          return succeededRead(countryId, reportId, runId, options);
        }
        throw new V2HouseholdReportFailedError(
          'The household function failed.',
          householdReportItem('failed')
        );
      }
    );
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      'POST /v2/user-households': () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
      [`POST ${LINKS_PATH}`]: () =>
        itemResponse(reportHouseholdLink({ user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
    });
    const { showWith } = renderSection(source);
    await user.click(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    );
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();

    // When
    showWith({ ...source, movedRuns: MOVED_TO_RERUN });

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockWaitForReport).toHaveBeenLastCalledWith(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      RERUN_ID,
      expect.anything()
    );
    expect(mockRerunReport).not.toHaveBeenCalled();
  });

  test('given the tab opens after a re-run of the report moved a household, listing its earlier run, then it opens at the new run', async () => {
    // Given: the list was read before the move was saved
    const { source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
    });

    // When
    renderSection({ ...source, movedRuns: MOVED_TO_RERUN });

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockWaitForReport.mock.calls.map((call) => call[2])).toEqual([RERUN_ID]);
  });

  test("given a household on the report whose read failed but whose run did not then Try again reads the link's run again, with no re-run", async () => {
    // Given: reading the link's run failed, though the run itself did not
    const user = userEvent.setup();
    mockWaitForReport.mockRejectedValueOnce(new Error('Internal server error'));
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([reportHouseholdLink()]),
    });
    renderSection(source);
    const retry = await screen.findByRole('button', { name: 'Try again' });

    // When
    await user.click(retry);

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockRerunReport).not.toHaveBeenCalled();
    expect(requests.some((request) => request.method === 'PATCH')).toBe(false);
    expect(mockWaitForReport).toHaveBeenLastCalledWith(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      V2_HOUSEHOLD_REPORT_IDS.RUN,
      expect.anything()
    );
  });

  test('given the first save fails before its link exists then Try again saves the household once, with no re-run', async () => {
    // Given: the first link fails, so the new saved household is deleted again
    const user = userEvent.setup();
    let linkPosts = 0;
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      'POST /v2/user-households': () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
      [`DELETE /v2/user-households/${NEW_SAVED_HOUSEHOLD_IDS[0]}`]: () => noContentResponse(),
      [`POST ${LINKS_PATH}`]: () => {
        linkPosts += 1;
        return linkPosts === 1
          ? errorResponse(503, 'The simulation service is unavailable.')
          : itemResponse(
              reportHouseholdLink({ user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0] }),
              201
            );
      },
    });
    renderSection(source);
    await user.click(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    );
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    const retry = await screen.findByRole('button', { name: 'Try again' });

    // When
    await user.click(retry);

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockRerunReport).not.toHaveBeenCalled();
    expect(requests.filter((request) => routeOf(request) === `POST ${LINKS_PATH}`)).toHaveLength(2);
  });

  test('given the owner removes a household while its first save is under way and its link cannot be deleted then the tab says the change was not saved', async () => {
    // Given: the new saved household is held until the household is removed
    const user = userEvent.setup();
    const held = heldOpen();
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      'POST /v2/user-households': () =>
        held.opened.then(() =>
          itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201)
        ),
      [`POST ${LINKS_PATH}`]: () =>
        itemResponse(reportHouseholdLink({ user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`]: () =>
        errorResponse(503, 'The API is unavailable.'),
    });
    renderSection(source);
    await user.click(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    );
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await waitFor(() =>
      expect(requests.some((request) => routeOf(request) === 'POST /v2/user-households')).toBe(true)
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Remove Household 1' }));
    held.release();

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The change was not saved: The API is unavailable.'
    );
  });

  test('given the owner removes a household while its first save is under way then its link is deleted once it exists', async () => {
    // Given: the new saved household is held until the household is removed
    const user = userEvent.setup();
    const held = heldOpen();
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      'POST /v2/user-households': () =>
        held.opened.then(() =>
          itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201)
        ),
      [`POST ${LINKS_PATH}`]: () =>
        itemResponse(reportHouseholdLink({ user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
      [`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`]: () => noContentResponse(),
    });
    renderSection(source);
    await user.click(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    );
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await waitFor(() =>
      expect(requests.some((request) => routeOf(request) === 'POST /v2/user-households')).toBe(true)
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Remove Household 1' }));
    held.release();

    // Then
    await waitFor(() =>
      expect(requests.map(routeOf)).toContain(`DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`)
    );
  });

  test('given the owner renames a household while its first save is under way then its saved household takes the new name once saved', async () => {
    // Given: the new saved household is held until the household is renamed
    const user = userEvent.setup();
    const held = heldOpen();
    const { requests, source } = ownerAccount({
      [`GET ${LINKS_PATH}`]: () => listResponse([]),
      'POST /v2/user-households': () =>
        held.opened.then(() =>
          itemResponse(
            userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0], name: 'Household 1' }),
            201
          )
        ),
      [`POST ${LINKS_PATH}`]: () =>
        itemResponse(reportHouseholdLink({ user_household_id: NEW_SAVED_HOUSEHOLD_IDS[0] }), 201),
      [`PATCH /v2/user-households/${NEW_SAVED_HOUSEHOLD_IDS[0]}`]: () =>
        itemResponse(userHouseholdItem({ id: NEW_SAVED_HOUSEHOLD_IDS[0], name: 'The Smiths' })),
    });
    renderSection(source);
    await user.click(
      await screen.findByRole('button', { name: 'Create and simulate a new household' })
    );
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await waitFor(() =>
      expect(requests.some((request) => routeOf(request) === 'POST /v2/user-households')).toBe(true)
    );

    // When
    const nameInput = screen.getByDisplayValue('Household 1');
    await user.clear(nameInput);
    await user.type(nameInput, 'The Smiths{Enter}');
    held.release();

    // Then
    await waitFor(() =>
      expect(
        requests.find(
          (request) =>
            routeOf(request) === `PATCH /v2/user-households/${NEW_SAVED_HOUSEHOLD_IDS[0]}`
        )?.body
      ).toEqual({ name: 'The Smiths' })
    );
  });
});

describe('HouseholdImpactSection on a shared link', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calculatedDocument = US_SINGLE_PARENT_V2_BODY.household_data;
    mockStoreHousehold.mockImplementation(async (body: V2HouseholdCreateBody) => {
      calculatedDocument = body.household_data;
      return storedV2Household('us', calculatedDocument);
    });
    mockFetchHousehold.mockImplementation(async () =>
      storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data)
    );
    mockSubmitReport.mockImplementation(async () => householdReportItem('pending'));
    mockWaitForReport.mockImplementation(async () => ({
      ...householdReportItem('succeeded'),
      result: {
        baseline: calculationOutput({ household: calculatedSituation(calculatedDocument, 12_000) }),
        reform: calculationOutput({ household: calculatedSituation(calculatedDocument, 13_000) }),
      },
    }));
    mockCalculate.mockImplementation(async () => ({
      baseline: runCalculationItem('baseline'),
      reform: runCalculationItem('reform'),
    }));
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
  });

  test("given a reader of the shared link then the owner's households open, and one the reader adds runs with the report's dynamic and is not saved to the report", async () => {
    // Given
    const user = userEvent.setup();
    renderSection({
      dynamicId: V2_DYNAMIC_ID,
      shared: [
        {
          id: LINK_IDS.FAMILY,
          name: FAMILY_LABEL,
          year: Number(HOUSEHOLD_YEAR),
          householdId: STORED_V2_HOUSEHOLD_ID,
          reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
          runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
        },
      ],
    });
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View impacts on a saved household' })
    ).not.toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Add another household' }));
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // Then
    await waitFor(() => expect(mockSubmitReport).toHaveBeenCalledOnce());
    expect(mockSubmitReport.mock.calls[0][0] as V2HouseholdReportRequest).toEqual(
      expect.objectContaining({ dynamicId: V2_DYNAMIC_ID })
    );
    // Not saved to the reader's own account either.
    await screen.findAllByRole('region', { name: 'Household impact' });
    expect(mockSaveCalculatedHousehold).not.toHaveBeenCalledWith(
      expect.objectContaining({ household: expect.anything() })
    );
  });
});

describe('HouseholdImpactSection while the page checks whether the reader owns the saved report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('given the check is under way then the tab waits for it, offering nothing to add', async () => {
    // When
    renderSection({ dynamicId: V2_DYNAMIC_ID, shared: [], ownerCheck: { state: 'checking' } });

    // Then
    expect(
      await screen.findByText('Checking whether this saved report is yours…')
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Create and simulate a new household' })
    ).not.toBeInTheDocument();
  });

  test('given the check failed then the tab says so and asks the page to check again', async () => {
    // Given
    const user = userEvent.setup();
    const retry = vi.fn();
    renderSection({
      dynamicId: V2_DYNAMIC_ID,
      shared: [],
      ownerCheck: { state: 'unknown', retry },
    });

    // When
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    // Then
    expect(
      screen.getByText('Could not check whether this saved report is yours')
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Create and simulate a new household' })
    ).not.toBeInTheDocument();
    expect(retry).toHaveBeenCalledOnce();
  });
});
