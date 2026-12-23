import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import HouseholdPanel from '@/components/flagship/reform/HouseholdPanel';
import {
  clearDraftReform,
  getDraftReform,
  setDraftHousehold,
  setDraftPopulation,
  setDraftYear,
  useDraftReform,
} from '@/libs/draftReform';
import { Household } from '@/models/Household';
import {
  FAMILY_LABEL,
  LATER_REPORT_YEAR,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_YEAR,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import { COPY_DIALOG_TEXT } from '@/tests/fixtures/components/flagship/household/copyHouseholdIntoYearDialogMocks';
import {
  DRAFT_HOUSEHOLD_NAME,
  FAMILY_WITH_EARLIER_DEFAULT_YEAR,
  HOUSEHOLD_WITH_THE_AGE_SET,
  HOUSEHOLD_WITHOUT_AN_AGE,
  NEW_DRAFT_HOUSEHOLD,
  NO_AGE_COPY_REFUSAL,
} from '@/tests/fixtures/libs/draftReformHouseholdMocks';

vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: 'ready', message: null, retry: vi.fn() }),
}));

/** The builder, tested on its own: a stand-in says which year it edits at. */
vi.mock('@/components/flagship/household/HouseholdBuilderPanel', () => ({
  default: ({ year }: { year: string }) => <p>Household builder for {year}</p>,
}));

/** The session's saved households: the family, set up for SAVED_HOUSEHOLD_YEAR. */
vi.mock('@/hooks/useSavedHouseholds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSavedHouseholds')>()),
  useSavedHouseholds: () => ({
    available: true,
    savedHouseholds: [SAVED_FAMILY],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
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
    localStorage.clear();
    clearDraftReform();
    setDraftHousehold('us', {
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });
  });

  test("given a saved household set up for another year is picked then the section asks before it copies it into the report's year", async () => {
    // Given
    const user = userEvent.setup();
    setDraftYear(Number(LATER_REPORT_YEAR));
    // A new household in the report's year, which the section does not ask about.
    setDraftHousehold('us', {
      household: Household.starter('us', LATER_REPORT_YEAR).toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });
    renderPanel();

    // When
    await user.click(screen.getByRole('button', { name: 'Add a saved household' }));
    await user.click(screen.getByRole('button', { name: new RegExp(FAMILY_LABEL) }));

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
        `This household is set up for ${SAVED_HOUSEHOLD_YEAR}. Copy it into ${LATER_REPORT_YEAR} to run the report.`
      )
    ).toBeInTheDocument();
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
