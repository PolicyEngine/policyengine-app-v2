import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  setDraftHousehold,
  setDraftPopulation,
  setDraftSavedHousehold,
  setDraftYear,
  startDraftReform,
  useDraftReform,
} from '@/libs/draftReform';
import { copyHouseholdToYear } from '@/libs/flagship/copyHouseholdToYear';
import { provisionParameters } from '@/libs/flagship/runReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  EDITED_FAMILY_HOUSEHOLD,
  FAMILY_HOUSEHOLD,
  FAMILY_LABEL,
  LATER_REPORT_YEAR,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_YEAR,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import {
  EDITED_NEW_HOUSEHOLD,
  PICKED_FAMILY,
  REPLACE_HOUSEHOLD_QUESTION,
  SAVED_TWO_YEAR_FAMILY,
  TWO_YEAR_COPY_REFUSAL,
} from '@/tests/fixtures/libs/draftReformHouseholdMocks';
import { CANONICAL_SPM_METADATA } from '@/tests/fixtures/spm/spmMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

vi.mock('@/hooks/useV3Parameters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Parameters')>()),
  useEnsureV3Parameters: () => ({
    status: 'ready',
    message: null,
    waiting: false,
    retry: () => undefined,
  }),
}));

/** The model's variables: loaded unless a test says otherwise. */
const mockVariables = vi.hoisted(() => ({ status: 'ready' as 'ready' | 'loading' }));
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: mockVariables.status, message: null, retry: vi.fn() }),
}));

/** The session's saved households: the family, and one no report year can take. */
vi.mock('@/hooks/useSavedHouseholds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSavedHouseholds')>()),
  useSavedHouseholds: () => ({
    available: true,
    savedHouseholds: [SAVED_FAMILY, SAVED_TWO_YEAR_FAMILY],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

/** What each run's hook says went wrong: nothing unless a test says otherwise. */
const mockRunErrors = vi.hoisted(() => ({
  societyWide: null as string | null,
  household: null as string | null,
}));

const mockRun = vi.fn();
vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({
    run: mockRun,
    isRunning: false,
    error: mockRunErrors.societyWide,
  }),
}));

const mockRunHousehold = vi.fn();
vi.mock('@/hooks/useRunHouseholdReport', () => ({
  useRunHouseholdReport: () => ({
    run: mockRunHousehold,
    isRunning: false,
    error: mockRunErrors.household,
  }),
}));

const mockCreate = vi.fn();
const mockFindMine = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ create: mockCreate, update: vi.fn(), findMine: mockFindMine }),
}));

vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({ findMine: vi.fn(), create: vi.fn(), update: vi.fn() }),
}));

const mockTrackRunStarted = vi.fn();
vi.mock('@/utils/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/analytics')>()),
  trackReportRunStarted: (...args: unknown[]) => mockTrackRunStarted(...args),
}));

/** A change to a parameter the seeded metadata has. */
const EXEMPTION_CHANGE = {
  path: 'gov.irs.income.exemption.amount',
  breadcrumb: 'IRS → Income → Exemption → Amount',
  unit: 'currency-USD',
  baselineValue: 5000,
  value: 6000,
};

const RUN_BUTTON = { name: 'Create new report' };

function RunBarHarness() {
  const draft = useDraftReform();
  return draft ? <DraftRunBar draft={draft} onSavingChange={vi.fn()} /> : null;
}

function renderRunBar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <RunBarHarness />
    </QueryClientProvider>
  );
}

type TestUser = ReturnType<typeof userEvent.setup>;

/** Opens the Population menu, whatever it reads now. */
async function openPopulationMenu(user: TestUser) {
  await user.click(screen.getByRole('button', { name: /^Population: / }));
}

/** Chooses the saved family from "My saved households". */
async function chooseSavedFamily(user: TestUser) {
  await openPopulationMenu(user);
  await user.click(screen.getByRole('option', { name: 'My saved households' }));
  await user.click(await screen.findByRole('option', { name: new RegExp(FAMILY_LABEL) }));
}

describe('DraftRunBar with a household', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVariables.status = 'ready';
    mockRunErrors.societyWide = null;
    mockRunErrors.household = null;
    localStorage.clear();
    clearDraftReform();
    // A model with SPM thresholds, which the family's household uses.
    seedDeductionMetadata({ spm: CANONICAL_SPM_METADATA });
    mockFindMine.mockResolvedValue([]);
    mockCreate.mockResolvedValue({ id: 'rf-new', v2PolicyId: 'policy-new' });
    startDraftReform('us', 'manual');
    addDraftProvision('us', EXEMPTION_CHANGE);
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given "A new household" is chosen then the draft runs on a new household of one adult', async () => {
    // Given
    const user = userEvent.setup();
    renderRunBar();

    // When
    await openPopulationMenu(user);
    await user.click(screen.getByRole('option', { name: 'A new household' }));

    // Then
    const population = getDraftReform()?.population;
    expect(population?.scope).toBe('household');
    expect(Object.keys(population?.household?.householdData.people ?? {})).toEqual(['you']);
    expect(
      await screen.findByRole('button', { name: 'Population: A new household' })
    ).toBeInTheDocument();
  });

  test('given one of "My saved households" is chosen then the draft runs on it, and the population names it', async () => {
    // Given
    const user = userEvent.setup();
    renderRunBar();

    // When
    await chooseSavedFamily(user);

    // Then
    const population = getDraftReform()?.population;
    expect(population?.scope).toBe('household');
    expect(population?.savedHouseholdId).toBe(SAVED_FAMILY.id);
    expect(population?.household).toEqual(SAVED_FAMILY.household.toJSON());
    expect(
      await screen.findByRole('button', { name: `Population: ${FAMILY_LABEL}` })
    ).toBeInTheDocument();
  });

  test("given a saved household the report's year cannot take then it is listed with the reason, and cannot be chosen", async () => {
    // Given
    const user = userEvent.setup();
    renderRunBar();

    // When
    await openPopulationMenu(user);
    await user.click(screen.getByRole('option', { name: 'My saved households' }));

    // Then
    const refused = await screen.findByRole('option', {
      name: new RegExp(SAVED_TWO_YEAR_FAMILY.label),
    });
    expect(refused).toHaveTextContent(TWO_YEAR_COPY_REFUSAL);
    expect(refused).toHaveAttribute('aria-disabled', 'true');
  });

  test('given a saved household in the draft then "A new household" starts a new one', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', PICKED_FAMILY);
    renderRunBar();

    // When
    await openPopulationMenu(user);
    await user.click(screen.getByRole('option', { name: 'A new household' }));

    // Then
    const population = getDraftReform()?.population;
    expect(population?.savedHouseholdId).toBeUndefined();
    expect(population?.householdName).toBe('');
    expect(Object.keys(population?.household?.householdData.people ?? {})).toEqual(['you']);
  });

  test('given a new household whose values are not saved then a saved one replaces it only once the reader says so', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', { household: EDITED_NEW_HOUSEHOLD.toJSON(), name: '', edited: true });
    renderRunBar();

    // When
    await chooseSavedFamily(user);

    // Then
    expect(await screen.findByText(REPLACE_HOUSEHOLD_QUESTION(FAMILY_LABEL))).toBeInTheDocument();
    expect(getDraftReform()?.population.household).toEqual(EDITED_NEW_HOUSEHOLD.toJSON());

    // When
    await user.click(screen.getByRole('button', { name: 'Keep this household' }));

    // Then
    expect(screen.queryByText(REPLACE_HOUSEHOLD_QUESTION(FAMILY_LABEL))).not.toBeInTheDocument();
    expect(getDraftReform()?.population.household).toEqual(EDITED_NEW_HOUSEHOLD.toJSON());

    // When
    await chooseSavedFamily(user);
    await user.click(await screen.findByRole('button', { name: 'Replace household' }));

    // Then
    expect(getDraftReform()?.population.savedHouseholdId).toBe(SAVED_FAMILY.id);
    expect(screen.queryByText(REPLACE_HOUSEHOLD_QUESTION(FAMILY_LABEL))).not.toBeInTheDocument();
  });

  test('given Save reform is pressed while the question waits then its answers are locked until the save ends', async () => {
    // Given
    const user = userEvent.setup();
    mockCreate.mockReturnValue(new Promise(() => {}));
    setDraftHousehold('us', { household: EDITED_NEW_HOUSEHOLD.toJSON(), name: '', edited: true });
    renderRunBar();
    await chooseSavedFamily(user);
    const replace = await screen.findByRole('button', { name: 'Replace household' });
    expect(replace.closest('[inert]')).toBeNull();

    // When
    await user.click(screen.getByRole('button', { name: 'Save reform' }));

    // Then
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(replace.closest('[inert]')).toHaveClass('tw:opacity-50');
    expect(screen.getByRole('button', { name: 'Keep this household' }).closest('[inert]')).toBe(
      replace.closest('[inert]')
    );
  });

  test('given a new household described in the draft and a place chosen since then "A new household" finds it again', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', { household: EDITED_NEW_HOUSEHOLD.toJSON(), name: '', edited: true });
    setDraftPopulation({ scope: 'national' });
    renderRunBar();

    // When
    await openPopulationMenu(user);
    await user.click(screen.getByRole('option', { name: 'A new household' }));

    // Then
    const population = getDraftReform()?.population;
    expect(population?.scope).toBe('household');
    expect(population?.household).toEqual(EDITED_NEW_HOUSEHOLD.toJSON());
  });

  test('given a changed saved household left for a place then keeping it runs the report on it again', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', {
      ...PICKED_FAMILY,
      household: EDITED_FAMILY_HOUSEHOLD.toJSON(),
      edited: true,
    });
    setDraftPopulation({ scope: 'national' });
    renderRunBar();

    // When
    await chooseSavedFamily(user);
    await user.click(await screen.findByRole('button', { name: 'Keep this household' }));

    // Then
    const population = getDraftReform()?.population;
    expect(population?.scope).toBe('household');
    expect(population?.household).toEqual(EDITED_FAMILY_HOUSEHOLD.toJSON());
  });

  test("given the report's year changes while the question waits then the new household is of the year it is put in", async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', {
      ...PICKED_FAMILY,
      household: EDITED_FAMILY_HOUSEHOLD.toJSON(),
      edited: true,
    });
    renderRunBar();
    await openPopulationMenu(user);
    await user.click(screen.getByRole('option', { name: 'A new household' }));

    // When
    act(() => setDraftYear(Number(LATER_REPORT_YEAR)));
    await user.click(await screen.findByRole('button', { name: 'Replace household' }));

    // Then
    const population = getDraftReform()?.population;
    expect(population?.savedHouseholdId).toBeUndefined();
    expect(population?.household?.year).toBe(Number(LATER_REPORT_YEAR));
  });

  test('given a run saves the household while the question waits then a later change does not bring the question back', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', { household: EDITED_NEW_HOUSEHOLD.toJSON(), name: '', edited: true });
    renderRunBar();
    await chooseSavedFamily(user);
    expect(await screen.findByText(REPLACE_HOUSEHOLD_QUESTION(FAMILY_LABEL))).toBeInTheDocument();

    // When
    act(() => setDraftSavedHousehold(SAVED_TWO_YEAR_FAMILY.id, getDraftReform()!));
    act(() => setDraftPopulation({ ...getDraftReform()!.population, householdEdited: true }));

    // Then
    expect(screen.queryByText(REPLACE_HOUSEHOLD_QUESTION(FAMILY_LABEL))).not.toBeInTheDocument();
  });

  test('given another draft arrives while the question waits then the question goes with the draft it was about', async () => {
    // Given
    const user = userEvent.setup();
    const editedHousehold = {
      household: EDITED_NEW_HOUSEHOLD.toJSON(),
      name: '',
      edited: true,
    };
    setDraftHousehold('us', editedHousehold);
    renderRunBar();
    await chooseSavedFamily(user);
    expect(await screen.findByText(REPLACE_HOUSEHOLD_QUESTION(FAMILY_LABEL))).toBeInTheDocument();
    const { startedAt } = getDraftReform()!;

    // When: a draft with a changed household of its own, all in one step.
    act(() => {
      vi.spyOn(Date, 'now').mockReturnValue(startedAt! + 1);
      clearDraftReform();
      startDraftReform('us', 'manual');
      addDraftProvision('us', EXEMPTION_CHANGE);
      setDraftHousehold('us', editedHousehold);
      vi.mocked(Date.now).mockRestore();
    });

    // Then
    expect(getDraftReform()?.startedAt).toBe(startedAt! + 1);
    expect(screen.queryByText(REPLACE_HOUSEHOLD_QUESTION(FAMILY_LABEL))).not.toBeInTheDocument();
  });

  test('given the submenu opens then its list has the focus, so a screen reader hears the household the keys are on', async () => {
    // Given
    const user = userEvent.setup();
    renderRunBar();

    // When
    await openPopulationMenu(user);
    await user.click(screen.getByRole('option', { name: 'My saved households' }));

    // Then
    const list = await screen.findByRole('listbox', { name: 'My saved households' });
    expect(list).toHaveFocus();
    // The list names the household the keys are on just after it is drawn.
    await waitFor(() =>
      expect(list).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: new RegExp(FAMILY_LABEL) }).id
      )
    );

    // When
    await user.tab();

    // Then
    expect(list).toHaveFocus();
  });

  test('given a household then the years offer one year, without a budget window', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', PICKED_FAMILY);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', { name: `Year: ${SAVED_HOUSEHOLD_YEAR}` }));

    // Then
    expect(await screen.findByLabelText('Report year')).toBeInTheDocument();
    expect(screen.queryByText('View budgetary impacts over:')).not.toBeInTheDocument();
  });

  test("given a household set up for another year than the report's then Create new report is off", () => {
    // Given
    setDraftHousehold('us', PICKED_FAMILY);
    setDraftYear(Number(LATER_REPORT_YEAR));

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', RUN_BUTTON)).toBeDisabled();
  });

  test("given the model's variables are still loading then Create new report is off for a household", () => {
    // Given
    mockVariables.status = 'loading';
    setDraftHousehold('us', PICKED_FAMILY);

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', RUN_BUTTON)).toBeDisabled();
  });

  test('given a household the household builder would not calculate then Create new report is off, and says why', () => {
    // Given
    seedDeductionMetadata();
    setDraftHousehold('us', PICKED_FAMILY);

    // When
    renderRunBar();

    // Then
    expect(screen.getByRole('button', RUN_BUTTON)).toBeDisabled();
    expect(
      screen.getByText("This version of the model can't use these thresholds.")
    ).toBeInTheDocument();
  });

  test("given a household in the report's year then Create new report saves the reform and runs a household report, not a society-wide one", async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', PICKED_FAMILY);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() => expect(mockRunHousehold).toHaveBeenCalledTimes(1));
    expect(mockRun).not.toHaveBeenCalled();
    const request = mockRunHousehold.mock.calls[0][0];
    expect(request.draft.population.savedHouseholdId).toBe(PICKED_FAMILY.savedHouseholdId);
    expect(request.reformId).toBe('rf-new');
    expect(mockTrackRunStarted).toHaveBeenCalledWith(
      expect.objectContaining({ regionKind: 'household', yearsInWindow: 1 })
    );
  });

  test.each([
    ['unchanged', FAMILY_HOUSEHOLD, 'Family credit'],
    [
      'with another year',
      copyHouseholdToYear(FAMILY_HOUSEHOLD, LATER_REPORT_YEAR),
      'Family credit',
    ],
    ['with other earnings', EDITED_FAMILY_HOUSEHOLD, 'Family credit (adjusted)'],
  ])(
    "given the reader's own household report in Build, %s, then Create new report is named by whether it changed",
    async (_change, household, newName) => {
      // Given: no saved reform has the report's values, and no name was typed
      const user = userEvent.setup();
      loadProvisionsIntoDraft('us', [EXEMPTION_CHANGE], {
        label: 'Family credit',
        year: household.year ?? undefined,
        household: { ...PICKED_FAMILY, household: household.toJSON() },
        report: {
          id: 'lfr-family',
          link: 'lfr-family',
          name: 'Family credit',
          reformId: null,
          household: PICKED_FAMILY.household,
          parameters: provisionParameters([EXEMPTION_CHANGE]),
        },
      });
      renderRunBar();

      // When
      await user.click(screen.getByRole('button', RUN_BUTTON));

      // Then
      await waitFor(() => expect(mockRunHousehold).toHaveBeenCalledTimes(1));
      expect(mockRunHousehold.mock.calls[0][0].title).toBe(newName);
    }
  );

  test.each([
    { saved: 'a saved reform', archived: undefined, reformId: 'rf-saved', newReforms: 0 },
    { saved: 'an archived reform', archived: true, reformId: 'rf-new', newReforms: 1 },
  ])(
    'given $saved with the same values then a household report runs under $reformId',
    async ({ archived, reformId, newReforms }) => {
      // Given
      const user = userEvent.setup();
      mockFindMine.mockResolvedValue([
        {
          id: 'rf-saved',
          countryId: 'us',
          label: 'Mine',
          parameters: [
            {
              name: EXEMPTION_CHANGE.path,
              values: [
                {
                  startDate: `${SAVED_HOUSEHOLD_YEAR}-01-01`,
                  endDate: '2100-12-31',
                  value: EXEMPTION_CHANGE.value,
                },
              ],
            },
          ],
          provenance: {},
          archived,
        },
      ]);
      setDraftHousehold('us', PICKED_FAMILY);
      renderRunBar();

      // When
      await user.click(screen.getByRole('button', RUN_BUTTON));

      // Then
      await waitFor(() => expect(mockRunHousehold).toHaveBeenCalledTimes(1));
      expect(mockRunHousehold.mock.calls[0][0].reformId).toBe(reformId);
      expect(mockCreate).toHaveBeenCalledTimes(newReforms);
    }
  );

  test('given a society-wide run failed earlier then its error does not show while a household report runs', async () => {
    // Given
    const user = userEvent.setup();
    mockRunErrors.societyWide = 'The society-wide report could not start.';
    setDraftHousehold('us', PICKED_FAMILY);
    renderRunBar();

    // When
    await user.click(screen.getByRole('button', RUN_BUTTON));

    // Then
    await waitFor(() => expect(mockRunHousehold).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('The society-wide report could not start.')).not.toBeInTheDocument();
  });
});
