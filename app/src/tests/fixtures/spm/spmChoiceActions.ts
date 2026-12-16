import { screen, waitFor, type userEvent } from '@test-utils';
import { expect } from 'vitest';
import { COUNTY_SEARCH_PLACEHOLDER, SPM_GEOGRAPHY_LABEL } from '@/tests/fixtures/spm/spmMocks';

type TestUser = ReturnType<typeof userEvent.setup>;

/** jsdom has no pointer capture, which the shared drop-down list (Radix Select) uses to open. */
export function allowSharedSelectPointerEvents(): void {
  Object.defineProperties(HTMLElement.prototype, {
    hasPointerCapture: { configurable: true, value: () => false },
    setPointerCapture: { configurable: true, value: () => {} },
    releasePointerCapture: { configurable: true, value: () => {} },
  });
}

/** Chooses a threshold from the SPM geography choice's list, by its words. */
export async function chooseThreshold(user: TestUser, threshold: string): Promise<void> {
  await user.click(screen.getByRole('combobox', { name: SPM_GEOGRAPHY_LABEL }));
  await user.click(await screen.findByRole('option', { name: threshold }));
}

/**
 * Opens a county list once its counties have loaded, searches it for the
 * county, and chooses it by the words the list shows.
 */
export async function chooseCounty(
  user: TestUser,
  county: string,
  list: string = 'County'
): Promise<void> {
  const trigger = screen.getByRole('combobox', { name: list });
  await waitFor(() => expect(trigger).toBeEnabled());
  await user.click(trigger);
  await user.type(screen.getByPlaceholderText(COUNTY_SEARCH_PLACEHOLDER), county);
  await user.click(await screen.findByRole('option', { name: county }));
}
