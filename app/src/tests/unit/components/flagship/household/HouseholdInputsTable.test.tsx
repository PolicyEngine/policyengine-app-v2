import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import HouseholdInputsTable, {
  householdInputRows,
  householdInputValue,
} from '@/components/flagship/household/HouseholdInputsTable';
import { Household } from '@/models/Household';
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

describe('householdInputRows', () => {
  test("given the model's lower-case labels then each input's name starts with a capital, as a saved reform's changes do", () => {
    const rows = householdInputRows(COUPLE, VARIABLES);

    expect(rows.map((row) => row.label)).toContain('Employment income');
    expect(rows.map((row) => row.label)).toContain('Age');
    expect(rows.map((row) => row.label)).not.toContain('age');
  });

  test('given a couple then each input says whose it is and its value in the year', () => {
    const rows = householdInputRows(COUPLE, VARIABLES);

    expect(rows).toContainEqual(
      expect.objectContaining({ label: 'Employment income', whose: 'You', value: '$50,000' })
    );
    expect(rows).toContainEqual(
      expect.objectContaining({ label: 'Age', whose: 'Your partner', value: '30' })
    );
  });

  test("given inputs set on the household's groups then each group's are listed under its name", () => {
    // The builder names the SPM unit "your household", as it names the household.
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

    const rows = householdInputRows(withGroupInputs, VARIABLES);

    expect(rows).toContainEqual(
      expect.objectContaining({
        label: 'Tax unit childcare',
        whose: 'Your tax unit',
        value: '$1,000',
      })
    );
    expect(rows).toContainEqual(
      expect.objectContaining({
        label: 'SPM unit pre-subsidy childcare',
        whose: 'Your household (SPM unit)',
        value: '$2,000',
      })
    );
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
  test("given a household then its table's rows, the heading row included, show the page behind them", () => {
    render(<HouseholdInputsTable household={COUPLE} variables={VARIABLES} />);

    const table = screen.getByRole('table', { name: 'Household inputs' });
    for (const row of within(table).getAllByRole('row')) {
      expect(row.style.backgroundColor).toBe('transparent');
    }
  });
});
