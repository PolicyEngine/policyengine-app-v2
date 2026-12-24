import { render, screen, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import SavedHouseholdOptions from '@/components/flagship/household/SavedHouseholdOptions';
import {
  FAMILY_LABEL,
  RETIRED_LABEL,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_IDS,
  SAVED_HOUSEHOLD_YEAR,
} from '@/tests/fixtures/api/savedHouseholdMocks';

const SAVED_COUPLE: SavedHousehold = {
  ...SAVED_FAMILY,
  id: SAVED_HOUSEHOLD_IDS.RETIRED,
  label: RETIRED_LABEL,
};

/** The session's saved households, which a test changes as another tab would. */
const mockSaved = vi.hoisted(() => ({ households: [] as unknown[] }));
vi.mock('@/hooks/useSavedHouseholds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSavedHouseholds')>()),
  useSavedHouseholds: () => ({
    available: true,
    savedHouseholds: mockSaved.households,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

function options() {
  return <SavedHouseholdOptions countryId="us" year={SAVED_HOUSEHOLD_YEAR} onSelect={vi.fn()} />;
}

/** The option the list names to a screen reader. */
function namedOption() {
  const id = screen.getByRole('listbox').getAttribute('aria-activedescendant');
  return screen.getAllByRole('option').find((option) => option.id === id);
}

describe('SavedHouseholdOptions', () => {
  beforeEach(() => {
    mockSaved.households = [SAVED_FAMILY, SAVED_COUPLE];
  });

  test('given the household the list names is deleted in another tab then the list names the next one', async () => {
    // Given
    const { rerender } = render(options());
    await waitFor(() => expect(namedOption()).toHaveTextContent(FAMILY_LABEL));

    // When
    mockSaved.households = [SAVED_COUPLE];
    rerender(options());

    // Then
    await waitFor(() => expect(namedOption()).toHaveTextContent(RETIRED_LABEL));
  });
});
