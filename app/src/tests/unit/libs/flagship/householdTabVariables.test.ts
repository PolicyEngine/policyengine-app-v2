import { describe, expect, test } from 'vitest';
import {
  HOUSEHOLD_VARIATION_VARIABLES,
  householdTabVariables,
} from '@/libs/flagship/householdTabVariables';
import type { MetadataState } from '@/types/metadata';

const YEAR = '2026';

/** A variable as the model information describes it: its entity and its parts, if any. */
const variable = (
  entity: string,
  parts: { adds?: string[] | string; subtracts?: string[] | string } = {}
) => ({ entity, label: entity, adds: parts.adds ?? null, subtracts: parts.subtracts ?? null });

/** The parameter naming the US taxes net income subtracts, as the catalog's part values give it. */
const US_TAX_PARTS_PARAMETER = 'gov.household.household_tax_parts';

/**
 * A small US model: net income adds market income and benefits and
 * subtracts taxes; benefits add SNAP and the EITC; taxes are named by a
 * parameter whose value changed in 2026.
 */
const US_METADATA = {
  parameters: {},
  v2PartParameterValues: {
    [US_TAX_PARTS_PARAMETER]: {
      '2020-01-01': ['income_tax'],
      '2026-01-01': ['income_tax', 'employee_payroll_tax'],
    },
  },
  variables: {
    household_net_income: variable('household', {
      adds: ['household_market_income', 'household_benefits'],
      subtracts: ['household_tax'],
    }),
    household_market_income: variable('household', { adds: ['employment_income'] }),
    employment_income: variable('person'),
    household_benefits: variable('household', { adds: ['snap', 'eitc', 'not_in_this_model'] }),
    snap: variable('spm_unit'),
    eitc: variable('tax_unit'),
    household_tax: variable('household', { adds: US_TAX_PARTS_PARAMETER }),
    income_tax: variable('tax_unit'),
    employee_payroll_tax: variable('person'),
    state_income_tax: variable('tax_unit'),
    ctc_value: variable('tax_unit'),
    household_health_benefits: variable('household'),
    premium_tax_credit_in_force: variable('tax_unit'),
    income_tax_before_credits: variable('tax_unit'),
    income_tax_capped_non_refundable_credits: variable('tax_unit'),
    income_tax_refundable_credits: variable('tax_unit'),
    marginal_tax_rate: variable('person'),
    age: variable('person'),
  },
} as unknown as MetadataState;

/** A small UK model, whose benefits are a formula total rather than a list of parts. */
const UK_METADATA = {
  parameters: {},
  variables: {
    household_net_income: variable('household', {
      adds: ['household_benefits'],
      subtracts: ['household_tax'],
    }),
    household_benefits: variable('household'),
    universal_credit: variable('benunit'),
    child_benefit: variable('benunit'),
    household_tax: variable('household', { adds: ['income_tax'] }),
    income_tax: variable('person'),
    marginal_tax_rate: variable('person'),
  },
} as unknown as MetadataState;

describe('householdTabVariables', () => {
  test("given net income's tree then every variable in it is asked for, through adds, subtracts and parameter-named parts", () => {
    // When
    const variables = householdTabVariables('us', YEAR, US_METADATA);

    // Then
    expect(variables).toEqual(
      expect.arrayContaining([
        'household_net_income',
        'household_market_income',
        'employment_income',
        'household_benefits',
        'snap',
        'eitc',
        'household_tax',
        'income_tax',
        'employee_payroll_tax',
      ])
    );
  });

  test('given a total the model calculates by a formula then the parts the breakdown follows are asked for', () => {
    // When
    const variables = householdTabVariables('uk', YEAR, UK_METADATA);

    // Then
    expect(variables).toEqual(expect.arrayContaining(['universal_credit', 'child_benefit']));
  });

  test("given the result's rows then each row's variable the model has is asked for", () => {
    // When
    const variables = householdTabVariables('us', YEAR, US_METADATA);

    // Then
    expect(variables).toEqual(expect.arrayContaining(['state_income_tax', 'ctc_value']));
  });

  test('given rows that net income may leave out then what it counts of them is asked for', () => {
    // When
    const variables = householdTabVariables('us', YEAR, US_METADATA);

    // Then
    expect(variables).toEqual(
      expect.arrayContaining(['household_health_benefits', 'premium_tax_credit_in_force'])
    );
  });

  test('given credits that go with an abolished tax then what tells the tax is abolished is asked for', () => {
    expect(householdTabVariables('us', YEAR, US_METADATA)).toEqual(
      expect.arrayContaining([
        'income_tax_before_credits',
        'income_tax_capped_non_refundable_credits',
        'income_tax_refundable_credits',
      ])
    );
  });

  test("given the marginal tax rate chart then the household's own marginal tax rate is left to that chart's own calculation", () => {
    expect(householdTabVariables('us', YEAR, US_METADATA)).not.toContain('marginal_tax_rate');
  });

  test('given a part or a row the model does not have then it is not asked for, and nothing twice', () => {
    // When
    const variables = householdTabVariables('us', YEAR, US_METADATA);

    // Then
    expect(variables).not.toContain('not_in_this_model');
    expect(variables).not.toContain('local_income_tax');
    expect(variables).not.toContain('age');
    expect(new Set(variables).size).toBe(variables.length);
  });
});

describe('HOUSEHOLD_VARIATION_VARIABLES', () => {
  test('given the variation charts then they ask for net income, the marginal tax rate and the varied earnings', () => {
    expect([...HOUSEHOLD_VARIATION_VARIABLES].sort()).toEqual(
      ['employment_income', 'household_net_income', 'marginal_tax_rate'].sort()
    );
  });
});

test('requests a tax added only by the reform alongside the baseline taxes', () => {
  const metadata = {
    ...US_METADATA,
    variables: {
      ...US_METADATA.variables,
      new_tax: US_METADATA.variables.income_tax,
    },
  };
  const values = [{ startDate: '2026-01-01', endDate: '2026-12-31', value: ['new_tax'] }];

  const variables = householdTabVariables('us', YEAR, metadata, {
    reform: { parameters: [{ name: US_TAX_PARTS_PARAMETER, values }] },
  });

  expect(variables).toEqual(
    expect.arrayContaining(['new_tax', 'income_tax', 'employee_payroll_tax'])
  );
});
