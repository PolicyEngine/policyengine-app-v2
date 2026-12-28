import { within } from '@test-utils';

/** A row as its reader sees it: the input's name, what stands under the name, and the value. */
function textOfRow(row: HTMLElement): string[] {
  const nameParts = [...within(row).getByRole('rowheader').children];
  return [...nameParts, within(row).getByRole('cell')].map((part) => part.textContent ?? '');
}

/**
 * The one table of a household's inputs in `container`, by the names of its
 * groups: "Household details" and each person, with the text of each row,
 * such as `['Childcare expenses', 'Your tax unit', '$1,000']`.
 */
export function householdInputsIn(container: HTMLElement): Record<string, string[][]> {
  const table = within(container).getByRole('table', { name: 'Household inputs' });
  return Object.fromEntries(
    within(table)
      .getAllByRole('rowgroup')
      .map((group) => {
        const [headingRow, ...rows] = within(group).getAllByRole('row');
        const [groupHeading] = within(headingRow).getAllByRole('columnheader');
        return [groupHeading.textContent ?? '', rows.map(textOfRow)];
      })
  );
}

/** Waits until `container` shows a household's inputs, then reads them (`householdInputsIn`). */
export async function findHouseholdInputsIn(
  container: HTMLElement
): Promise<Record<string, string[][]>> {
  await within(container).findByRole('table', { name: 'Household inputs' });
  return householdInputsIn(container);
}
