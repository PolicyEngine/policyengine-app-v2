import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import HouseholdPanel from '@/components/flagship/reform/HouseholdPanel';
import {
  clearDraftReform,
  getDraftReform,
  setDraftHousehold,
  setDraftPopulation,
  setDraftSavedHousehold,
  setDraftYear,
  useDraftReform,
} from '@/libs/draftReform';
import { UNTITLED_HOUSEHOLD } from '@/libs/flagship/draftLabels';
import type { Household } from '@/models/Household';
import {
  FAMILY_LABEL,
  LATER_REPORT_YEAR,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_YEAR,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import { COPY_DIALOG_TEXT } from '@/tests/fixtures/components/flagship/household/copyHouseholdIntoYearDialogMocks';
import {
  DRAFT_HOUSEHOLD_NAME,
  EDITED_NEW_HOUSEHOLD,
  FAMILY_WITH_EARLIER_DEFAULT_YEAR,
  HOUSEHOLD_WITH_THE_AGE_SET,
  HOUSEHOLD_WITHOUT_AN_AGE,
  NEW_DRAFT_HOUSEHOLD,
  NO_AGE_COPY_REFUSAL,
  PICKED_FAMILY,
} from '@/tests/fixtures/libs/draftReformHouseholdMocks';

/** The model's variables: loaded unless a test says otherwise. */
const mockVariables = vi.hoisted(() => ({ status: 'ready' as 'ready' | 'loading' }));
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: mockVariables.status, message: null, retry: vi.fn() }),
}));

/** The builder, tested on its own: a stand-in says which year it edits at, and sets earnings. */
vi.mock('@/components/flagship/household/HouseholdBuilderPanel', () => ({
  default: ({ year, onChange }: { year: string; onChange: (household: Household) => void }) => (
    <div>
      <p>Household builder for {year}</p>
      <button type="button" onClick={() => onChange(EDITED_NEW_HOUSEHOLD)}>
        Set earnings
      </button>
    </div>
  ),
}));

function PanelHarness() {
  const draft = useDraftReform();
  return draft ? <HouseholdPanel draft={draft} /> : null;
}

function renderPanel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <PanelHarness />
    </QueryClientProvider>
  );
}

describe('HouseholdPanel', () => {
  beforeEach(() => {
    mockVariables.status = 'ready';
    localStorage.clear();
    clearDraftReform();
    setDraftHousehold('us', {
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });
  });

  test('given a new household then its builder is open, and the arrow closes it', async () => {
    // Given
    const user = userEvent.setup();
    renderPanel();
    expect(screen.getByText(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`)).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Collapse household' }));

    // Then
    expect(
      screen.queryByText(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`)
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand household' })).toBeInTheDocument();
  });

  test('given a saved household then the section names it, its builder closed until the arrow opens it', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', PICKED_FAMILY);
    renderPanel();
    expect(screen.getByRole('button', { name: 'Rename the household' })).toHaveTextContent(
      PICKED_FAMILY.name
    );
    expect(screen.queryByText('Married · 2 children')).not.toBeInTheDocument();
    expect(
      screen.queryByText(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`)
    ).not.toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Expand household' }));

    // Then
    expect(screen.getByText(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`)).toBeInTheDocument();
  });

  test('given a run saves the new household then its builder stays open', () => {
    // Given
    renderPanel();

    // When
    act(() => setDraftSavedHousehold(SAVED_FAMILY.id, getDraftReform()!));

    // Then
    expect(getDraftReform()?.population.savedHouseholdId).toBe(SAVED_FAMILY.id);
    expect(screen.getByText(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`)).toBeInTheDocument();
  });

  test('given the pencil is clicked then the name typed is the one the household is saved under', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', { household: NEW_DRAFT_HOUSEHOLD.toJSON(), name: '' });
    renderPanel();
    expect(screen.getByRole('button', { name: 'Rename the household' })).toHaveTextContent(
      UNTITLED_HOUSEHOLD
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Rename the household' }));
    const nameField = screen.getByRole('textbox', { name: 'Household name' });
    expect(nameField).toHaveAttribute('placeholder', 'Name your household');
    await user.type(nameField, 'Renters{Enter}');

    // Then
    expect(getDraftReform()?.population.householdName).toBe('Renters');
    expect(screen.getByRole('button', { name: 'Rename the household' })).toHaveTextContent(
      'Renters'
    );
  });

  test('given the variables are still loading then the household can already be named', async () => {
    // Given
    const user = userEvent.setup();
    mockVariables.status = 'loading';
    setDraftHousehold('us', { household: NEW_DRAFT_HOUSEHOLD.toJSON(), name: '' });
    renderPanel();
    expect(
      screen.getByRole('status', { name: 'Loading the household builder' })
    ).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Rename the household' }));
    await user.type(screen.getByRole('textbox', { name: 'Household name' }), 'Renters{Enter}');

    // Then
    expect(getDraftReform()?.population.householdName).toBe('Renters');
  });

  test('given a value set in the builder then the draft holds it, marked as not saved', async () => {
    // Given
    const user = userEvent.setup();
    renderPanel();

    // When
    await user.click(screen.getByRole('button', { name: 'Set earnings' }));

    // Then
    const population = getDraftReform()?.population;
    expect(population?.household).toEqual(EDITED_NEW_HOUSEHOLD.toJSON());
    expect(population?.householdEdited).toBe(true);
  });

  test("given a saved household set up for another year then the section asks before it copies it into the report's year", async () => {
    // Given
    const user = userEvent.setup();
    setDraftYear(Number(LATER_REPORT_YEAR));
    setDraftHousehold('us', { ...PICKED_FAMILY, name: FAMILY_LABEL });
    renderPanel();

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG_TEXT.TITLE(LATER_REPORT_YEAR) })
    ).toHaveTextContent(
      COPY_DIALOG_TEXT.BODY(FAMILY_LABEL, SAVED_HOUSEHOLD_YEAR, LATER_REPORT_YEAR)
    );
    expect(getDraftReform()?.population.household?.year).toBe(Number(SAVED_HOUSEHOLD_YEAR));

    // When
    await user.click(
      screen.getByRole('button', { name: COPY_DIALOG_TEXT.CONFIRM(LATER_REPORT_YEAR) })
    );

    // Then
    const population = getDraftReform()?.population;
    expect(population?.household?.year).toBe(Number(LATER_REPORT_YEAR));
    expect(population?.savedHouseholdId).toBe(SAVED_FAMILY.id);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('given the copy is cancelled then the household stays in its own year, the section says so, and it can ask again', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', {
      household: SAVED_FAMILY.household.toJSON(),
      name: FAMILY_LABEL,
      savedHouseholdId: SAVED_FAMILY.id,
    });
    setDraftYear(Number(LATER_REPORT_YEAR));
    renderPanel();

    // When
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    // Then
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getDraftReform()?.population.household?.year).toBe(Number(SAVED_HOUSEHOLD_YEAR));
    expect(
      screen.getByText(
        `This household is set up for ${SAVED_HOUSEHOLD_YEAR}. Copy it into ${LATER_REPORT_YEAR} to create a report.`
      )
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Expand household' }));
    expect(screen.getByText(`Household builder for ${SAVED_HOUSEHOLD_YEAR}`)).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Ask again' }));

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG_TEXT.TITLE(LATER_REPORT_YEAR) })
    ).toBeInTheDocument();
  });

  test('given the copy is cancelled and the report year changes away and back then the section asks again', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', {
      household: SAVED_FAMILY.household.toJSON(),
      name: FAMILY_LABEL,
      savedHouseholdId: SAVED_FAMILY.id,
    });
    setDraftYear(Number(LATER_REPORT_YEAR));
    renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    // When
    act(() => setDraftYear(Number(SAVED_HOUSEHOLD_YEAR)));
    act(() => setDraftYear(Number(LATER_REPORT_YEAR)));

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG_TEXT.TITLE(LATER_REPORT_YEAR) })
    ).toBeInTheDocument();
  });

  test('given the copy is cancelled during a run then the run saving the household does not ask again', async () => {
    // Given
    const user = userEvent.setup();
    setDraftYear(Number(LATER_REPORT_YEAR));
    renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    // When
    act(() => setDraftSavedHousehold(SAVED_FAMILY.id, getDraftReform()!));

    // Then
    expect(getDraftReform()?.population.savedHouseholdId).toBe(SAVED_FAMILY.id);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask again' })).toBeInTheDocument();
  });

  test('given the copy is cancelled and another tab chooses another household then the section asks about that one', async () => {
    // Given
    const user = userEvent.setup();
    setDraftYear(Number(LATER_REPORT_YEAR));
    renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    // When: the draft changes with no choice made in this page.
    act(() => setDraftHousehold('us', PICKED_FAMILY));

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG_TEXT.TITLE(LATER_REPORT_YEAR) })
    ).toBeInTheDocument();
  });

  test('given the copy is cancelled and the household changed then a run saving it does not ask again', async () => {
    // Given
    const user = userEvent.setup();
    setDraftYear(Number(LATER_REPORT_YEAR));
    renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Set earnings' }));

    // When
    act(() => setDraftSavedHousehold(SAVED_FAMILY.id, getDraftReform()!));

    // Then
    expect(getDraftReform()?.population.savedHouseholdId).toBe(SAVED_FAMILY.id);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test("given a household whose inputs are in the report's year but whose default year is not then the section asks too", async () => {
    // Given
    setDraftHousehold('us', {
      household: FAMILY_WITH_EARLIER_DEFAULT_YEAR.toJSON(),
      name: FAMILY_LABEL,
    });
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));

    // When
    renderPanel();

    // Then
    expect(
      await screen.findByRole('dialog', { name: COPY_DIALOG_TEXT.TITLE(SAVED_HOUSEHOLD_YEAR) })
    ).toBeInTheDocument();
  });

  test('given a copy the editor refuses then the section shows why, and the household stays as it was', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', { household: HOUSEHOLD_WITHOUT_AN_AGE.toJSON(), name: '' });
    setDraftYear(Number(LATER_REPORT_YEAR));
    renderPanel();

    // When
    await user.click(
      await screen.findByRole('button', { name: COPY_DIALOG_TEXT.CONFIRM(LATER_REPORT_YEAR) })
    );

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(NO_AGE_COPY_REFUSAL);
    expect(getDraftReform()?.population.household).toEqual(HOUSEHOLD_WITHOUT_AN_AGE.toJSON());
  });

  test('given a copy the editor refused then, once the household is fixed, asking again copies it', async () => {
    // Given
    const user = userEvent.setup();
    setDraftHousehold('us', { household: HOUSEHOLD_WITHOUT_AN_AGE.toJSON(), name: '' });
    setDraftYear(Number(LATER_REPORT_YEAR));
    renderPanel();
    await user.click(
      await screen.findByRole('button', { name: COPY_DIALOG_TEXT.CONFIRM(LATER_REPORT_YEAR) })
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(NO_AGE_COPY_REFUSAL);
    // The builder's edit: an age set for "you".
    act(() =>
      setDraftPopulation({
        ...getDraftReform()!.population,
        household: HOUSEHOLD_WITH_THE_AGE_SET.toJSON(),
      })
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Ask again' }));
    await user.click(
      await screen.findByRole('button', { name: COPY_DIALOG_TEXT.CONFIRM(LATER_REPORT_YEAR) })
    );

    // Then
    expect(getDraftReform()?.population.household?.year).toBe(Number(LATER_REPORT_YEAR));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
