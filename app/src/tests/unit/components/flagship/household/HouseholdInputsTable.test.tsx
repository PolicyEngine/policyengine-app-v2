import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import HouseholdInputsTable, {
  householdInputGroups,
  householdInputValue,
} from '@/components/flagship/household/HouseholdInputsTable';
import { Household } from '@/models/Household';
import { householdInputsIn } from '@/tests/fixtures/components/flagship/household/householdInputsTableRows';
import type { VariableInfo } from '@/utils/VariableResolver';

const YEAR = '2026';

/** The model's variables as the catalog names them: in lower case. */
function variable(name: string, label: string, extra: Partial<VariableInfo> = {}): VariableInfo {
  return {
    name,
    label,
    entity: 'person',
    valueType: 'float',
    defaultValue: 0,
    isInputVariable: true,
    hiddenInput: false,
    moduleName: '',
    ...extra,
  };
}

const VARIABLES: Record<string, VariableInfo> = {
  age: variable('age', 'age', { unit: 'year' }),
  employment_income: variable('employment_income', 'employment income', {
    unit: 'currency-USD',
  }),
  tax_unit_childcare_expenses: variable('tax_unit_childcare_expenses', 'tax unit childcare', {
    entity: 'tax_unit',
    unit: 'currency-USD',
  }),
  spm_unit_pre_subsidy_childcare_expenses: variable(
    'spm_unit_pre_subsidy_childcare_expenses',
    'SPM unit pre-subsidy childcare',
    { entity: 'spm_unit', unit: 'currency-USD' }
  ),
  state_name: variable('state_name', 'State', {
    valueType: 'Enum',
    possibleValues: [{ value: 'CA', label: 'California' }],
  }),
};

const COUPLE = Household.starter('us', YEAR)
  .withBuilderMaritalStatus(YEAR, 'married')
  .setPersonVariableAtYear('you', 'employment_income', YEAR, 50000);

/** A US household as API v1 stores it, with people and groups under any keys. */
const usHousehold = (
  data: Parameters<typeof Household.fromV1CreationPayload>[0]['data']
): Household => Household.fromV1CreationPayload({ country_id: 'us', data });

/** Each group's heading, with the names of the inputs under it. */
const namesByGroup = (household: Household) =>
  householdInputGroups(household, VARIABLES).map(({ label, rows }) => [
    label,
    rows.map((row) => row.label),
  ]);

/** The inputs listed under one heading. */
const rowsUnder = (household: Household, heading: string) =>
  householdInputGroups(household, VARIABLES).find(({ label }) => label === heading)?.rows;

describe('householdInputGroups', () => {
  test("given the model's lower-case labels then each input's name starts with a capital, as a saved reform's changes do", () => {
    const names = rowsUnder(COUPLE, 'You')?.map((row) => row.label);

    expect(names).toContain('Employment income');
    expect(names).toContain('Age');
    expect(names).not.toContain('age');
  });

  test("given a couple with children then the household's inputs come first, then each person's under that person's name", () => {
    // Given
    const family = COUPLE.withBuilderChildCount(YEAR, 2).setGroupVariableAtYear(
      'households',
      'your household',
      'state_name',
      YEAR,
      'CA'
    );

    // Then
    expect(namesByGroup(family).map(([heading]) => heading)).toEqual([
      'Household details',
      'You',
      'Your partner',
      'Your first dependent',
      'Your second dependent',
    ]);
    expect(rowsUnder(family, 'Household details')).toEqual([
      expect.objectContaining({ label: 'State', value: 'California' }),
    ]);
    expect(rowsUnder(family, 'You')).toContainEqual(
      expect.objectContaining({ label: 'Employment income', value: '$50,000' })
    );
    expect(rowsUnder(family, 'Your partner')).toContainEqual(
      expect.objectContaining({ label: 'Age', value: '30' })
    );
  });

  test('given an input of the tax unit then it is under Household details and names the tax unit', () => {
    // Given: the builder names the SPM unit "your household", as it names the household
    const withGroupInputs = COUPLE.setGroupVariableAtYear(
      'taxUnits',
      'your tax unit',
      'tax_unit_childcare_expenses',
      YEAR,
      1000
    ).setGroupVariableAtYear(
      'spmUnits',
      'your household',
      'spm_unit_pre_subsidy_childcare_expenses',
      YEAR,
      2000
    );

    // Then
    const details = rowsUnder(withGroupInputs, 'Household details');
    expect(details).toContainEqual(
      expect.objectContaining({
        label: 'Tax unit childcare',
        unit: 'Your tax unit',
        value: '$1,000',
      })
    );
    expect(details).toContainEqual(
      expect.objectContaining({
        label: 'SPM unit pre-subsidy childcare',
        unit: 'Your household (SPM unit)',
        value: '$2,000',
      })
    );
  });

  test("given a UK household with a child then the child's group has the name Build shows", () => {
    // Given
    const ukFamily = Household.starter('uk', YEAR).withBuilderChildCount(YEAR, 1);

    // Then
    const headings = namesByGroup(ukFamily).map(([heading]) => heading);
    expect(headings).toContain('Your first child');
    expect(headings).not.toContain('Your first dependent');
  });

  test("given inputs stored without a year, or only for other years, then they are listed too, an other year's with that year", () => {
    // Given
    const { people, ...groups } = COUPLE.toV1CreationPayload().data;
    const stored = Household.fromAppInput({
      ...Household.fromV1CreationPayload({
        country_id: 'us',
        data: {
          ...groups,
          people: {
            ...people,
            you: {
              ...people.you,
              // API v2 can hold a value without a year, which the app's own type leaves out.
              is_disabled: true as unknown as Record<string, boolean>,
              rent: { 2024: 9000, 2025: 12000 },
            },
          },
        },
      }).toJSON(),
      year: Number(YEAR),
    });

    // Then
    const rows = rowsUnder(stored, 'You');
    expect(rows).toContainEqual(expect.objectContaining({ label: 'Is disabled', value: 'Yes' }));
    expect(rows?.filter(({ label }) => label === 'Rent')).toEqual([
      expect.objectContaining({ value: '9000', year: '2024' }),
      expect.objectContaining({ value: '12000', year: '2025' }),
    ]);
    // An input with a value in the household's own year lists that one alone.
    expect(rows?.filter(({ label }) => label === 'Employment income')).toEqual([
      expect.not.objectContaining({ year: expect.anything() }),
    ]);
  });

  test("given a UK household's input of another year then its year is the tax year too", () => {
    // Given
    const { people, ...groups } = Household.starter('uk', YEAR).toV1CreationPayload().data;
    const household = Household.fromAppInput({
      ...Household.fromV1CreationPayload({
        country_id: 'uk',
        data: { ...groups, people: { ...people, you: { ...people.you, rent: { 2025: 9000 } } } },
      }).toJSON(),
      year: Number(YEAR),
    });

    // When
    render(<HouseholdInputsTable household={household} />);

    // Then
    expect(screen.getByRole('rowheader', { name: /Rent/ })).toHaveTextContent('2025-26');
  });

  test('given a person with no inputs then that person has no group', () => {
    // Given
    const { people, ...groups } = COUPLE.toV1CreationPayload().data;
    const partnerWithoutInputs = Household.fromV1CreationPayload({
      country_id: 'us',
      data: { ...groups, people: { ...people, 'your partner': {} } },
    });

    // Then
    const headings = namesByGroup(partnerWithoutInputs).map(([heading]) => heading);
    expect(headings).toContain('You');
    expect(headings).not.toContain('Your partner');
  });

  test("given a household with two groups of the kind households then each input shows its household's name", () => {
    // Given
    const twoHouseholds = usHousehold({
      people: { you: {}, 'your partner': {} },
      households: {
        household1: { members: ['you'], state_name: { 2026: 'CA' } },
        household2: { members: ['your partner'], state_name: { 2026: 'NY' } },
      },
    });

    // Then
    expect(rowsUnder(twoHouseholds, 'Household details')).toEqual([
      expect.objectContaining({ label: 'State', unit: 'Household 1', value: 'California' }),
      expect.objectContaining({ label: 'State', unit: 'Household 2', value: 'NY' }),
    ]);
  });

  test('given no variables then each input shows its name as words and its stored value', () => {
    const you = householdInputGroups(COUPLE).find(({ label }) => label === 'You');

    expect(you?.rows).toContainEqual(
      expect.objectContaining({ label: 'Employment income', value: '50000' })
    );
  });

  test("given groups with the app's generated keys then each is named readably, with its kind when the name doesn't say it", () => {
    // Given
    const generatedKeys = usHousehold({
      people: { you: {} },
      households: { household1: { members: ['you'], state_name: { 2026: 'CA' } } },
      tax_units: { taxUnit1: { members: ['you'], tax_unit_childcare_expenses: { 2026: 1000 } } },
      spm_units: {
        household1: { members: ['you'], spm_unit_pre_subsidy_childcare_expenses: { 2026: 2000 } },
      },
    });

    // Then: a lone household's own inputs name no group.
    expect(
      rowsUnder(generatedKeys, 'Household details')?.map(({ label, unit }) => [label, unit])
    ).toEqual([
      ['State', undefined],
      ['Tax unit childcare', 'Tax unit 1'],
      ['SPM unit pre-subsidy childcare', 'Household 1 (SPM unit)'],
    ]);
  });

  test("given people with keys Build doesn't make then each name reads as words and keeps its own capitals", () => {
    // Given
    const otherKeys = usHousehold({
      people: {
        person1: { age: { 2026: 40 } },
        older_child: { age: { 2026: 12 } },
        'Ana Diaz': { age: { 2026: 38 } },
        'DeShawn McDonald': { age: { 2026: 41 } },
      },
    });

    // Then
    const headings = namesByGroup(otherKeys).map(([heading]) => heading);
    expect([...headings].sort()).toEqual([
      'Ana Diaz',
      'DeShawn McDonald',
      'Older child',
      'Person 1',
    ]);
  });
});

describe('householdInputValue', () => {
  test('given a loss then the amount keeps its minus sign', () => {
    expect(householdInputValue(-1200, VARIABLES.employment_income)).toBe('−$1,200');
  });

  test('given a choice then it reads as the option the model names', () => {
    expect(householdInputValue('CA', VARIABLES.state_name)).toBe('California');
  });

  test('given a switch then it reads Yes or No', () => {
    // Anthony's visual review of 51c42afeb: "Put the Booleans back to yes/no."
    expect(householdInputValue(true)).toBe('Yes');
    expect(householdInputValue(false)).toBe('No');
  });

  test("given an amount with cents then it shows two decimals, as the app's other values do", () => {
    expect(householdInputValue(1234.5, VARIABLES.employment_income)).toBe('$1,234.50');
  });

  test('given a share then it reads as a percentage', () => {
    const share = variable('share', 'share', { unit: '/1' });

    expect(householdInputValue(0.125, share)).toBe('12.5%');
  });
});

describe('HouseholdInputsTable', () => {
  test('given a household with no year then each input shows its latest value under the heading Value', () => {
    // Given: a household has no year only when none of its values has one.
    const withoutYear = usHousehold({
      // API v2 can hold a value without a year, which the app's own type leaves out.
      people: { you: { age: 40 as unknown as Record<string, number> } },
    });
    expect(withoutYear.year).toBeNull();

    // When
    const { container } = render(
      <HouseholdInputsTable household={withoutYear} variables={VARIABLES} />
    );

    // Then
    expect(screen.getAllByRole('columnheader').map((heading) => heading.textContent)).toEqual([
      'You',
      'Value',
    ]);
    expect(householdInputsIn(container)).toEqual({ You: [['Age', '40']] });
  });

  test('given a household with no people then it says so', () => {
    render(<HouseholdInputsTable household={Household.empty('us', YEAR)} />);

    expect(screen.getByText('This household has no people.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test("given a household then its table's rows, the heading row included, show the page behind them", () => {
    render(<HouseholdInputsTable household={COUPLE} variables={VARIABLES} />);

    const table = screen.getByRole('table', { name: 'Household inputs' });
    for (const row of within(table).getAllByRole('row')) {
      expect(row.style.backgroundColor).toBe('transparent');
    }
  });

  test('given two groups then each repeats the year over its values', () => {
    render(<HouseholdInputsTable household={COUPLE} variables={VARIABLES} />);

    expect(
      within(screen.getByRole('table', { name: 'Household inputs' }))
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['You', YEAR, 'Your partner', YEAR]);
  });

  test('given a UK household then the year over its values is the tax year', () => {
    render(<HouseholdInputsTable household={Household.starter('uk', YEAR)} />);

    expect(screen.getByRole('columnheader', { name: '2026-27' })).toBeInTheDocument();
  });
});
