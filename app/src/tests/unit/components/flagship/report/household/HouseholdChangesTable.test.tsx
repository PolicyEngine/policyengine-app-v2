import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import HouseholdChangesTable from '@/components/flagship/report/household/HouseholdChangesTable';
import { colors, spacing, typography } from '@/designTokens';
import { compareHouseholds } from '@/libs/flagship/householdRun';
import {
  boxCells,
  groupBox,
  linesBetweenRows,
} from '@/tests/fixtures/components/flagship/report/groupedTableBoxes';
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

  // Anthony's visual review of the household inputs, 2026-12-28: "Put them into rounded-off
  // boxes, one per person". The household report's changes are drawn by the same table.
  test("given two groups then each is in a rounded box of its own, as a household's inputs are", () => {
    // When
    render(<HouseholdChangesTable impact={LARGER_CREDIT} countryId="us" />);

    // Then
    const groups = within(screen.getByRole('table', { name: 'What changes' })).getAllByRole(
      'rowgroup'
    );
    expect(groups).toHaveLength(2);
    for (const group of groups) {
      expect(groupBox(group)).toEqual({
        top: true,
        bottom: true,
        left: true,
        right: true,
        corners: Array(4).fill(spacing.radius.container),
      });
    }
  });

  test("given two groups then each box is white, as a household's inputs' boxes are", () => {
    // When
    render(<HouseholdChangesTable impact={LARGER_CREDIT} countryId="us" />);

    // Then
    const groups = within(screen.getByRole('table', { name: 'What changes' })).getAllByRole(
      'rowgroup'
    );
    for (const cell of groups.flatMap(boxCells)) {
      expect(cell).toHaveStyle({ backgroundColor: colors.background.primary });
    }
  });

  // Anthony's visual review of the household inputs, 2026-12-29: "Make the year the same style
  // as, e.g., \"Your second dependent\"". The changes' column headings are the year's kind.
  test("given a group then its column headings have its name's style, as a household's inputs' year has", () => {
    // When
    render(<HouseholdChangesTable impact={LARGER_CREDIT} countryId="us" />);

    // Then
    const [firstGroup] = within(screen.getByRole('table', { name: 'What changes' })).getAllByRole(
      'rowgroup'
    );
    const headings = within(firstGroup).getAllByRole('columnheader');
    expect(headings.map((heading) => heading.textContent)).toEqual([
      'Taxes and benefits',
      'Baseline',
      'Reform',
      'Change',
    ]);
    for (const heading of headings) {
      expect(heading).toHaveStyle({
        fontSize: typography.fontSize.base,
        fontWeight: String(typography.fontWeight.semibold),
        color: colors.text.primary,
      });
    }
  });

  test('given a group with a total then only the total has a line above it', () => {
    // When
    render(<HouseholdChangesTable impact={LARGER_CREDIT} countryId="us" />);

    // Then
    const [withTotal] = within(screen.getByRole('table', { name: 'What changes' })).getAllByRole(
      'rowgroup'
    );
    expect(linesBetweenRows(withTotal)).toEqual([false, true]);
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
