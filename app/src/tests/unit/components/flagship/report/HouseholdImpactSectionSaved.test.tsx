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
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import { Household } from '@/models/Household';
import { store } from '@/store';
import {
  FAMILY_LABEL,
  routeRequests,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_IDS,
  userHouseholdItem,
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
  rerunV2HouseholdReport: (...args: unknown[]) => mockRerunReport(...args),
}));

// The client re-runs go through, with the reader's credential.
const REPORT_CLIENT = { name: 'report client' };
vi.mock('@/hooks/useV2Reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV2Reports')>()),
  useV2ReportClient: () => REPORT_CLIENT,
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
vi.mock('@/hooks/useSavedHouseholds', () => ({
  useSavedHouseholds: () => ({
    available: true,
    savedHouseholds: offeredSavedHouseholds(),
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

// The household builder is tested on its own.
vi.mock('@/components/household/HouseholdBuilderForm', () => ({
  default: () => <div aria-label="Household builder" />,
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

/** The copy dialog's text, word for word, for a household of `householdYear` named `name`. */
const COPY_DIALOG = {
  TITLE: `Use this household in ${HOUSEHOLD_YEAR}?`,
  BODY: (name: string, householdYear: string) =>
    `"${name}" is set up for ${householdYear}. This report calculates ${HOUSEHOLD_YEAR}, so PolicyEngine will create a duplicate household, copying the household's values from ${householdYear} to ${HOUSEHOLD_YEAR}.`,
  CONFIRM: `Add a copy for ${HOUSEHOLD_YEAR}`,
} as const;

/** Opens "Add a saved household" and picks the saved household whose name matches. */
async function pickSavedHousehold(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: 'Add a saved household' }));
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
 * report's links take.
 */
function ownerAccount(routes: Parameters<typeof routeRequests>[1]) {
  const { fetchMock, context } = createTestApiContext('us');
  const requests = routeRequests(fetchMock, {
    'GET /v2/user-households': () => pageResponse([userHouseholdItem()]),
    ...routes,
  });
  const source: ReportHouseholdsSource = {
    dynamicId: V2_DYNAMIC_ID,
    owner: { account: context, userReportId: USER_REPORT_ID },
  };
  return { requests, source };
}

function renderSection(savedHouseholds: ReportHouseholdsSource) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <HouseholdImpactSection
        countryId="us"
        year={HOUSEHOLD_YEAR}
        baselinePolicyId={String(store.getState().metadata.currentLawId)}
        reformPolicyId={V2_REFORM_POLICY_ID}
        savedHouseholds={savedHouseholds}
      />
    </QueryClientProvider>
  );
}

const routeOf = (request: { method: string; path: string }) => `${request.method} ${request.path}`;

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
    await user.click(await screen.findByRole('button', { name: 'Add a household' }));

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
    await user.click(await screen.findByRole('button', { name: 'Add a household' }));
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
    expect(await screen.findByRole('button', { name: 'Add a household' })).toBeInTheDocument();
    expect(requests.filter((request) => request.method !== 'GET').map(routeOf)).toEqual([
      `DELETE ${LINKS_PATH}/${LINK_IDS.FAMILY}`,
    ]);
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
    await user.click(await screen.findByRole('button', { name: 'Add a saved household' }));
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
    expect(screen.getByRole('button', { name: 'Add a household' })).toBeInTheDocument();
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
      tabVariables(),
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
    await user.click(await screen.findByRole('button', { name: 'Add a household' }));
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
    await user.click(await screen.findByRole('button', { name: 'Add a household' }));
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
    await user.click(await screen.findByRole('button', { name: 'Add a household' }));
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
    await user.click(await screen.findByRole('button', { name: 'Add a household' }));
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
    expect(screen.queryByRole('button', { name: 'Add a saved household' })).not.toBeInTheDocument();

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
    expect(screen.queryByRole('button', { name: 'Add a household' })).not.toBeInTheDocument();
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
    expect(screen.queryByRole('button', { name: 'Add a household' })).not.toBeInTheDocument();
    expect(retry).toHaveBeenCalledOnce();
  });
});
