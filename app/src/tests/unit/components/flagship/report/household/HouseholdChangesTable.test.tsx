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
  CALIFORNIA_PARENT_HIGHER_TAX_CREDIT_AND_BENEFIT_RESULT,
  CALIFORNIA_PARENT_RESULT,
  HIGHER_EARNING_PARENT_RESULT,
  HIGHER_EARNING_PARENT_WITHOUT_FEDERAL_TAX_RESULT,
  HOUSEHOLD_YEAR,
  MEDICAID_LOST_RESULT,
  MEDICAID_RESULT,
  REFORM_RESULT,
  REFORM_RESULT_WITH_REMAINDER,
  UK_PARENT_HIGHER_TAX_RESULT,
  UK_PARENT_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';

/** A tax, a credit in that tax and a benefit, which all rise. */
const TAX_CREDIT_AND_BENEFIT = compareHouseholds(
  CALIFORNIA_PARENT_RESULT,
  CALIFORNIA_PARENT_HIGHER_TAX_CREDIT_AND_BENEFIT_RESULT,
  HOUSEHOLD_YEAR,
  'us'
);
const NOTHING_CHANGED = compareHouseholds(BASELINE_RESULT, BASELINE_RESULT, HOUSEHOLD_YEAR, 'us');

const whatChanges = () => screen.getByRole('table', { name: 'What changes' });
const onlyGroup = () => within(whatChanges()).getByRole('rowgroup');
const columnHeadings = () => within(whatChanges()).getAllByRole('columnheader');

/** Each row under the headings: its name as the page of a phone-size window folds it, then its amounts. */
const rowsShown = () =>
  within(whatChanges())
    .getAllByRole('rowheader')
    .map((name) => [
      name.textContent,
      ...within(name.closest('tr')!)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ]);

/** The amount in a row's last column. */
const effectOf = (rowName: RegExp) =>
  within(within(whatChanges()).getByRole('row', { name: rowName }))
    .getAllByRole('cell')
    .at(-1)!;

describe('HouseholdChangesTable', () => {
  // Anthony's visual review, on a table of two groups that both listed a larger credit's $2,800:
  // "Did the Rivera family gain $2,800 total, or $2,800 from lowered federal income taxes and a
  // further $2,800 from an increased Child Tax Credit value?"
  test('given a tax, a credit in it and a benefit that change then one group lists each once, with net income last', () => {
    // When
    render(<HouseholdChangesTable impact={TAX_CREDIT_AND_BENEFIT} countryId="us" />);

    // Then
    expect(columnHeadings().map((heading) => heading.textContent)).toEqual([
      'Taxes and benefits',
      'Baseline',
      'Reform',
      'Effect on net income',
    ]);
    expect(rowsShown()).toEqual([
      ['Federal income tax before credits$1,385 → $1,662', '$1,385', '$1,662', '−$277'],
      ['Child Tax Credit$4,400 → $5,062', '$4,400', '$5,062', '+$662'],
      ['SNAP$1,122 → $2,523', '$1,122', '$2,523', '+$1,401'],
      ['Net income$52,249 → $54,035', '$52,249', '$54,035', '+$1,786'],
    ]);
  });

  test('given a larger credit and the same tax before credits then only the credit is listed', () => {
    // When
    render(
      <HouseholdChangesTable
        impact={compareHouseholds(BASELINE_RESULT, REFORM_RESULT, HOUSEHOLD_YEAR, 'us')}
        countryId="us"
      />
    );

    // Then
    expect(rowsShown()).toEqual([
      ['Child Tax Credit$4,400 → $5,400', '$4,400', '$5,400', '+$1,000'],
      ['Net income$72,000 → $73,000', '$72,000', '$73,000', '+$1,000'],
    ]);
  });

  test.each([
    ['a larger credit', BASELINE_RESULT, REFORM_RESULT],
    [
      'a tax, a credit and a benefit that rise',
      CALIFORNIA_PARENT_RESULT,
      CALIFORNIA_PARENT_HIGHER_TAX_CREDIT_AND_BENEFIT_RESULT,
    ],
    [
      'an abolished tax',
      HIGHER_EARNING_PARENT_RESULT,
      HIGHER_EARNING_PARENT_WITHOUT_FEDERAL_TAX_RESULT,
    ],
  ])(
    'given %s then the last column adds up to the change in net income, without "Other"',
    (_change, before, after) => {
      // When
      render(
        <HouseholdChangesTable
          impact={compareHouseholds(before, after, HOUSEHOLD_YEAR, 'us')}
          countryId="us"
        />
      );

      // Then
      expect(within(whatChanges()).queryByRole('row', { name: /^Other/ })).not.toBeInTheDocument();
      const effects = rowsShown().map((row) =>
        Number(row.at(-1)!.replace('−', '-').replace(/[+$,]/g, ''))
      );
      const netIncomeEffect = effects.pop();
      expect(effects.reduce((sum, effect) => sum + effect, 0)).toBe(netIncomeEffect);
    }
  );

  test('given a UK household then its table is the same, in pounds', () => {
    // When
    render(
      <HouseholdChangesTable
        impact={compareHouseholds(
          UK_PARENT_RESULT,
          UK_PARENT_HIGHER_TAX_RESULT,
          HOUSEHOLD_YEAR,
          'uk'
        )}
        countryId="uk"
      />
    );

    // Then
    expect(rowsShown()).toEqual([
      ['Income Tax£2,286 → £2,515', '£2,286', '£2,515', '−£229'],
      ['Universal Credit£13,372 → £13,498', '£13,372', '£13,498', '+£126'],
      ['Net income£38,941 → £38,838', '£38,941', '£38,838', '−£103'],
    ]);
  });

  // Anthony, on the table's drawings: "I don't think we should use red as the drop, instead
  // using black".
  test('given a gain and a loss then the gain is teal and the loss is black', () => {
    // When
    render(<HouseholdChangesTable impact={TAX_CREDIT_AND_BENEFIT} countryId="us" />);

    // Then
    expect(effectOf(/^Child Tax Credit/)).toHaveStyle({ color: colors.primary[700] });
    expect(effectOf(/^Federal income tax before credits/)).toHaveStyle({
      color: colors.text.primary,
    });
  });

  test('given part of the change is in no row then "Other" has its effect, without amounts', () => {
    // When
    render(
      <HouseholdChangesTable
        impact={compareHouseholds(
          BASELINE_RESULT,
          REFORM_RESULT_WITH_REMAINDER,
          HOUSEHOLD_YEAR,
          'us'
        )}
        countryId="us"
      />
    );

    // Then
    expect(rowsShown()).toEqual([
      ['Child Tax Credit$4,400 → $5,400', '$4,400', '$5,400', '+$1,000'],
      ['Other', '—', '—', '+$40'],
      ['Net income$72,000 → $73,040', '$72,000', '$73,040', '+$1,040'],
    ]);
  });

  test('given only Medicaid changes, which net income leaves out, then its row shows with no effect', () => {
    // When
    render(
      <HouseholdChangesTable
        impact={compareHouseholds(MEDICAID_RESULT, MEDICAID_LOST_RESULT, HOUSEHOLD_YEAR, 'us')}
        countryId="us"
      />
    );

    // Then
    expect(rowsShown()).toEqual([
      ['Medicaid$6,000 → $0', '$6,000', '$0', '$0'],
      ['Net income$22,000 → $22,000', '$22,000', '$22,000', '$0'],
    ]);
  });

  // Anthony's visual review of the household inputs, 2026-12-28: "Put them into rounded-off
  // boxes, one per person". The household report's changes are drawn by the same table.
  test("given the table then it is in a rounded white box, as a household's inputs are", () => {
    // When
    render(<HouseholdChangesTable impact={TAX_CREDIT_AND_BENEFIT} countryId="us" />);

    // Then
    expect(groupBox(onlyGroup())).toEqual({
      top: true,
      bottom: true,
      left: true,
      right: true,
      corners: Array(4).fill(spacing.radius.container),
    });
    for (const cell of boxCells(onlyGroup())) {
      expect(cell).toHaveStyle({ backgroundColor: colors.background.primary });
    }
  });

  // Anthony's visual review of the household inputs, 2026-12-29: "Make the year the same style
  // as, e.g., \"Your second dependent\"". The changes' column headings are the year's kind.
  test("given the table then its column headings have its name's style, as a household's inputs' year has", () => {
    // When
    render(<HouseholdChangesTable impact={TAX_CREDIT_AND_BENEFIT} countryId="us" />);

    // Then
    for (const heading of columnHeadings()) {
      expect(heading).toHaveStyle({
        fontSize: typography.fontSize.base,
        fontWeight: String(typography.fontWeight.semibold),
        color: colors.text.primary,
      });
    }
  });

  test('given the rows then only net income has a line above it', () => {
    // When
    render(<HouseholdChangesTable impact={TAX_CREDIT_AND_BENEFIT} countryId="us" />);

    // Then
    expect(linesBetweenRows(onlyGroup())).toEqual([false, false, false, true]);
  });

  test('given a narrow page then the long heading takes two lines, so the names keep their room', () => {
    // When
    render(<HouseholdChangesTable impact={TAX_CREDIT_AND_BENEFIT} countryId="us" />);

    // Then
    const heading = screen.getByRole('columnheader', { name: 'Effect on net income' });
    expect(within(heading).getByText('net income')).toHaveClass('tw:block', 'tw:sm:inline');
  });

  test('given a change then both amounts also show under its name, for a narrow page', () => {
    // When
    render(<HouseholdChangesTable impact={TAX_CREDIT_AND_BENEFIT} countryId="us" />);

    // Then
    const name = screen.getByRole('rowheader', { name: /Child Tax Credit/ });
    expect(within(name).getByText('$4,400 → $5,062')).toHaveClass('tw:sm:hidden');
    const [baseline, reform, effect] = within(name.closest('tr')!).getAllByRole('cell');
    expect(baseline).toHaveClass('tw:hidden', 'tw:sm:table-cell');
    expect(reform).toHaveClass('tw:hidden', 'tw:sm:table-cell');
    expect(effect).not.toHaveClass('tw:hidden');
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
