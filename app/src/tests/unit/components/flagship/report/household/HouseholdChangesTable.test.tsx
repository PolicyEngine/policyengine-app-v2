import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import HouseholdChangesTable from '@/components/flagship/report/household/HouseholdChangesTable';
import { compareHouseholds } from '@/libs/flagship/householdRun';
import {
  BASELINE_RESULT,
  HOUSEHOLD_YEAR,
  REFORM_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';

/** A larger Child Tax Credit, which lowers the household's federal income tax by $1,000. */
const LARGER_CREDIT = compareHouseholds(BASELINE_RESULT, REFORM_RESULT, HOUSEHOLD_YEAR, 'us');
const NOTHING_CHANGED = compareHouseholds(BASELINE_RESULT, BASELINE_RESULT, HOUSEHOLD_YEAR, 'us');

describe('HouseholdChangesTable', () => {
  test('given taxes and credits that change then both groups are in one table, with net income as the total of the first', () => {
    // When
    render(<HouseholdChangesTable impact={LARGER_CREDIT} countryId="us" />);

    // Then
    const table = screen.getByRole('table', { name: 'What changes' });
    const groups = within(table)
      .getAllByRole('rowgroup')
      .map((group) => {
        const [heading, ...lines] = within(group).getAllByRole('row');
        return {
          headings: within(heading)
            .getAllByRole('columnheader')
            .map((cell) => cell.textContent),
          values: lines.map((line) =>
            within(line)
              .getAllByRole('cell')
              .map((cell) => cell.textContent)
          ),
        };
      });
    expect(groups).toEqual([
      {
        headings: ['Taxes and benefits', 'Baseline', 'Reform', 'Change'],
        values: [
          ['$3,000', '$2,000', '−$1,000'],
          ['$72,000', '$73,000', '+$1,000'],
        ],
      },
      {
        headings: ['Credits and benefits', 'Baseline', 'Reform', 'Change'],
        values: [['$4,400', '$5,400', '+$1,000']],
      },
    ]);
  });

  test('given a change then both amounts also show under its name, for a narrow page', () => {
    // When
    render(<HouseholdChangesTable impact={LARGER_CREDIT} countryId="us" />);

    // Then
    const name = screen.getByRole('rowheader', { name: /Federal income tax/ });
    expect(within(name).getByText('$3,000 → $2,000')).toHaveClass('tw:sm:hidden');
    const [baseline, reform, change] = within(name.closest('tr')!).getAllByRole('cell');
    expect(baseline).toHaveClass('tw:hidden', 'tw:sm:table-cell');
    expect(reform).toHaveClass('tw:hidden', 'tw:sm:table-cell');
    expect(change).not.toHaveClass('tw:hidden');
  });

  test('given nothing changes then it says so in place of a table', () => {
    // When
    render(<HouseholdChangesTable impact={NOTHING_CHANGED} countryId="us" />);

    // Then
    expect(
      screen.getByText("No change in this household's taxes or benefits.")
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
