import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import { V2ApiError } from '@/api/v2UserClient';
import NewHouseholdView, {
  SAVE_FAILED_MESSAGE,
} from '@/components/flagship/household/NewHouseholdView';
import type { HouseholdReportRunRequest } from '@/hooks/useRunHouseholdReport';
import { CURRENT_LAW_REPORT_TITLE, UNTITLED_HOUSEHOLD } from '@/libs/flagship/draftLabels';
import type { Household } from '@/models/Household';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  EXEMPTION_PATH,
  seedDeductionMetadata,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  LARGER_EXEMPTION_AMOUNT,
  LARGER_EXEMPTION_REFORM,
  START_FAILED_MESSAGE,
} from '@/tests/fixtures/components/flagship/household/HouseholdRunBoxMocks';
import {
  LATER_NEW_HOUSEHOLD_YEAR,
  NEW_HOUSEHOLD_EARNINGS,
  NEW_HOUSEHOLD_NAME,
  NEW_HOUSEHOLD_YEAR,
  SAVED_NEW_HOUSEHOLD_ID,
  savedNewHousehold,
  THRESHOLDS_REFUSED_MESSAGE,
} from '@/tests/fixtures/components/flagship/household/NewHouseholdViewMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { CANONICAL_SPM_METADATA } from '@/tests/fixtures/spm/spmMocks';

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

vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: 'ready', message: null, retry: vi.fn() }),
}));

/** The builder, tested on its own: a stand-in says which year it edits, and sets earnings. */
vi.mock('@/components/flagship/household/HouseholdBuilderPanel', () => ({
  default: ({
    household,
    year,
    onChange,
  }: {
    household: Household;
    year: string;
    onChange: (household: Household) => void;
  }) => (
    <div>
      <p>Household builder for {year}</p>
      <button
        type="button"
        onClick={() =>
          onChange(household.setPersonVariableAtYear('you', 'employment_income', year, 40000))
        }
      >
        Set earnings
      </button>
    </div>
  ),
}));

/** Whether the run fails to start, as the hook says when it does. */
const mockRunOutcome = vi.hoisted(() => ({ fails: false }));
const mockRun = vi.fn();
vi.mock('@/hooks/useRunHouseholdReport', async () => {
  const { useState } = await import('react');
  return {
    useRunHouseholdReport: () => {
      const [error, setError] = useState<string | null>(null);
      return {
        run: async (request: HouseholdReportRunRequest) => {
          mockRun(request);
          setError(mockRunOutcome.fails ? START_FAILED_MESSAGE : null);
          return null;
        },
        isRunning: false,
        error,
      };
    },
  };
});

const mockSave = vi.fn();
const mockRename = vi.fn();
// The saved household as the store reads it again: null once it was deleted.
const mockReadSaved = vi.fn();
vi.mock('@/hooks/useSavedHouseholds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSavedHouseholds')>()),
  useSaveHousehold: () => ({ mutateAsync: mockSave, isPending: false }),
  useRenameSavedHousehold: () => ({ mutateAsync: mockRename, isPending: false }),
  useSavedHouseholdStore: () => ({
    store: { get: mockReadSaved },
    scope: 'signed-in',
    countryId: 'us',
  }),
}));

/** The user-household association a second save makes, apart from the first's. */
const SECOND_SAVED_NEW_HOUSEHOLD_ID = 'b7a1c2d3-0000-4000-8000-000000000002';

/** Saves from now on make the second association. */
const saveAsSecondAssociation = () =>
  mockSave.mockImplementation(
    async ({ household, label }: { household: Household; label: string }) => ({
      ...savedNewHousehold(household, label),
      id: SECOND_SAVED_NEW_HOUSEHOLD_ID,
    })
  );

const mockFindReforms = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindReforms, create: vi.fn(), update: vi.fn() }),
}));

const BAR = 'Household actions';
const CURRENT_LAW_RUN = 'Create current-law report';
const REFORM_RUN = 'Create new report';

const onDiscard = vi.fn();
const onSaved = vi.fn();

/** The new household's page, once the saved reforms have been read. */
async function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <NewHouseholdView onDiscard={onDiscard} onSaved={onSaved} />
    </QueryClientProvider>
  );
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  return { bar: screen.getByRole('region', { name: BAR }) };
}

/** Names the household in its section, as in Build. */
async function nameHousehold(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: 'Rename the household' }));
  await user.type(screen.getByRole('textbox', { name: 'Household name' }), `${name}{Enter}`);
}

/** The household the save was given, and the name it was saved under. */
function savedArguments(): { household: Household; label: string } {
  return mockSave.mock.calls[0][0];
}

describe('NewHouseholdView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRunOutcome.fails = false;
    // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    // The model covers 2025 to 2027, and can use a US household's poverty thresholds.
    seedDeductionMetadata({ spm: CANONICAL_SPM_METADATA });
    mockFindReforms.mockResolvedValue([]);
    mockSave.mockImplementation(
      async ({ household, label }: { household: Household; label: string }) =>
        savedNewHousehold(household, label)
    );
    mockRename.mockReset();
    mockRename.mockResolvedValue(undefined);
    mockReadSaved.mockImplementation(async (savedHouseholdId: string) => ({
      id: savedHouseholdId,
    }));
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test("given the new household's page then Build's household section sits over Build's bar, under current law", async () => {
    // When
    const { bar } = await renderPage();

    // Then
    expect(screen.getByRole('button', { name: 'Rename the household' })).toHaveTextContent(
      UNTITLED_HOUSEHOLD
    );
    const builder = screen.getByText(`Household builder for ${NEW_HOUSEHOLD_YEAR}`);
    expect(builder.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      within(bar).getByRole('button', { name: `Year: ${NEW_HOUSEHOLD_YEAR}` })
    ).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Reform: Current law' })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Discard' })).toBeEnabled();
    expect(within(bar).getByRole('button', { name: 'Save household' })).toBeEnabled();
    expect(within(bar).getByRole('button', { name: CURRENT_LAW_RUN })).toBeEnabled();
  });

  test('given a name and Save household then the household is saved under that name in its year, and nothing runs', async () => {
    // Given
    const user = userEvent.setup();
    const { bar } = await renderPage();
    await nameHousehold(user, NEW_HOUSEHOLD_NAME);
    await user.click(screen.getByRole('button', { name: 'Set earnings' }));

    // When
    await user.click(within(bar).getByRole('button', { name: 'Save household' }));

    // Then
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const { household, label } = savedArguments();
    expect(label).toBe(NEW_HOUSEHOLD_NAME);
    expect(
      household.getPersonVariableAtYear('you', 'employment_income', String(NEW_HOUSEHOLD_YEAR))
    ).toBe(NEW_HOUSEHOLD_EARNINGS);
    expect(onSaved.mock.calls[0][0]).toMatchObject({ id: SAVED_NEW_HOUSEHOLD_ID });
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given Create current-law report then the household is saved first, and a report of current law alone runs on it', async () => {
    // Given
    const user = userEvent.setup();
    const { bar } = await renderPage();

    // When
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave.mock.invocationCallOrder[0]).toBeLessThan(mockRun.mock.invocationCallOrder[0]);
    const request: HouseholdReportRunRequest = mockRun.mock.calls[0][0];
    expect(request).toMatchObject({
      year: NEW_HOUSEHOLD_YEAR,
      title: CURRENT_LAW_REPORT_TITLE,
      provisions: [],
      reformId: null,
    });
    expect((request.savedHousehold as SavedHousehold).id).toBe(SAVED_NEW_HOUSEHOLD_ID);
    expect(onSaved).not.toHaveBeenCalled();
  });

  test('given a saved reform chosen then the button reads Create new report, and the run sends the reform', async () => {
    // Given
    const user = userEvent.setup();
    mockFindReforms.mockResolvedValue([LARGER_EXEMPTION_REFORM]);
    const { bar } = await renderPage();
    await user.click(within(bar).getByRole('button', { name: 'Reform: Current law' }));
    await user.click(await screen.findByRole('option', { name: LARGER_EXEMPTION_REFORM.label! }));

    // When
    await user.click(await within(bar).findByRole('button', { name: REFORM_RUN }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const request: HouseholdReportRunRequest = mockRun.mock.calls[0][0];
    expect(request).toMatchObject({
      title: LARGER_EXEMPTION_REFORM.label,
      reformId: LARGER_EXEMPTION_REFORM.id,
    });
    expect(request.provisions).toEqual([
      expect.objectContaining({ path: EXEMPTION_PATH, value: LARGER_EXEMPTION_AMOUNT }),
    ]);
  });

  test("given a household that can't run then both buttons are off, Build's message says why, and nothing is saved", async () => {
    // Given: the model can't use the poverty thresholds a new US household starts on
    store.dispatch(clearMetadata());
    seedDeductionMetadata();

    // When
    const { bar } = await renderPage();

    // Then
    expect(within(bar).getByText(THRESHOLDS_REFUSED_MESSAGE)).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Save household' })).toBeDisabled();
    expect(within(bar).getByRole('button', { name: CURRENT_LAW_RUN })).toBeDisabled();
    expect(mockSave).not.toHaveBeenCalled();
  });

  test('given a save that fails then the page says so, and runs nothing', async () => {
    // Given
    const user = userEvent.setup();
    mockSave.mockRejectedValue(new Error('Saved work is temporarily unavailable.'));
    const { bar } = await renderPage();

    // When
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    expect(await within(bar).findByRole('alert')).toHaveTextContent(SAVE_FAILED_MESSAGE);
    expect(mockRun).not.toHaveBeenCalled();
    expect(within(bar).getByRole('button', { name: CURRENT_LAW_RUN })).toBeEnabled();
  });

  test('given the report pressed again after a start that failed then the unchanged household is saved once', async () => {
    // Given
    const user = userEvent.setup();
    mockRunOutcome.fails = true;
    const { bar } = await renderPage();
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));
    expect(await within(bar).findByRole('alert')).toHaveTextContent(START_FAILED_MESSAGE);

    // When
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect((mockRun.mock.calls[1][0].savedHousehold as SavedHousehold).id).toBe(
      SAVED_NEW_HOUSEHOLD_ID
    );
  });

  test('given the household renamed after a start that failed then the saved household is renamed, and not saved again', async () => {
    // Given
    const user = userEvent.setup();
    mockRunOutcome.fails = true;
    const { bar } = await renderPage();
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));
    expect(await within(bar).findByRole('alert')).toHaveTextContent(START_FAILED_MESSAGE);
    await nameHousehold(user, NEW_HOUSEHOLD_NAME);

    // When
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockRename).toHaveBeenCalledExactlyOnceWith({
      savedHouseholdId: SAVED_NEW_HOUSEHOLD_ID,
      label: NEW_HOUSEHOLD_NAME,
    });
    expect(mockRun.mock.calls[1][0].savedHousehold).toMatchObject({
      id: SAVED_NEW_HOUSEHOLD_ID,
      label: NEW_HOUSEHOLD_NAME,
    });
  });

  test('given the household renamed after a start that failed, and its saved copy deleted since, then it is saved again and run', async () => {
    // Given
    const user = userEvent.setup();
    mockRunOutcome.fails = true;
    mockRename.mockRejectedValue(new V2ApiError(404, 'User household not found'));
    const { bar } = await renderPage();
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));
    expect(await within(bar).findByRole('alert')).toHaveTextContent(START_FAILED_MESSAGE);
    await nameHousehold(user, NEW_HOUSEHOLD_NAME);
    mockRunOutcome.fails = false;
    saveAsSecondAssociation();

    // When
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
    expect(mockSave).toHaveBeenCalledTimes(2);
    expect(mockSave.mock.calls[1][0].label).toBe(NEW_HOUSEHOLD_NAME);
    expect(mockRun.mock.calls[1][0].savedHousehold).toMatchObject({
      id: SECOND_SAVED_NEW_HOUSEHOLD_ID,
      label: NEW_HOUSEHOLD_NAME,
    });
    expect(within(bar).queryByText(SAVE_FAILED_MESSAGE)).not.toBeInTheDocument();
  });

  test('given the unchanged household pressed again after a start that failed, and its saved copy deleted since, then it is saved again and run', async () => {
    // Given
    const user = userEvent.setup();
    mockRunOutcome.fails = true;
    const { bar } = await renderPage();
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));
    expect(await within(bar).findByRole('alert')).toHaveTextContent(START_FAILED_MESSAGE);
    mockReadSaved.mockResolvedValue(null);
    mockRunOutcome.fails = false;
    saveAsSecondAssociation();

    // When
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
    expect(mockReadSaved).toHaveBeenCalledWith(SAVED_NEW_HOUSEHOLD_ID);
    expect(mockSave).toHaveBeenCalledTimes(2);
    expect(mockRun.mock.calls[1][0].savedHousehold).toMatchObject({
      id: SECOND_SAVED_NEW_HOUSEHOLD_ID,
    });
  });

  test('given a rename that fails for another reason then the page says so, saves nothing more and runs nothing', async () => {
    // Given
    const user = userEvent.setup();
    mockRunOutcome.fails = true;
    mockRename.mockRejectedValue(new V2ApiError(503, 'Saved work is temporarily unavailable.'));
    const { bar } = await renderPage();
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));
    expect(await within(bar).findByRole('alert')).toHaveTextContent(START_FAILED_MESSAGE);
    await nameHousehold(user, NEW_HOUSEHOLD_NAME);

    // When
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    expect(await within(bar).findByRole('alert')).toHaveTextContent(SAVE_FAILED_MESSAGE);
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockRun).toHaveBeenCalledTimes(1);
  });

  test('given another year then the household is copied into it, and is saved and run in it', async () => {
    // Given
    const user = userEvent.setup();
    const { bar } = await renderPage();
    await user.click(within(bar).getByRole('button', { name: `Year: ${NEW_HOUSEHOLD_YEAR}` }));
    await user.click(await screen.findByRole('combobox', { name: 'Report year' }));
    await user.click(await screen.findByRole('option', { name: String(LATER_NEW_HOUSEHOLD_YEAR) }));

    // When
    expect(
      await screen.findByText(`Household builder for ${LATER_NEW_HOUSEHOLD_YEAR}`)
    ).toBeInTheDocument();
    await user.click(within(bar).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockRun.mock.calls[0][0]).toMatchObject({ year: LATER_NEW_HOUSEHOLD_YEAR });
    expect(
      savedArguments().household.getPersonVariableAtYear(
        'you',
        'age',
        String(LATER_NEW_HOUSEHOLD_YEAR)
      )
    ).toBeDefined();
  });

  test('given Discard then the list opens and nothing is saved', async () => {
    // Given
    const user = userEvent.setup();
    const { bar } = await renderPage();

    // When
    await user.click(within(bar).getByRole('button', { name: 'Discard' }));

    // Then
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockRun).not.toHaveBeenCalled();
  });
});
