import { useState } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { render, screen, userEvent } from '@test-utils';
import { fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, test, vi } from 'vitest';
import HouseholdBuilderPanel from '@/components/flagship/household/HouseholdBuilderPanel';
import {
  householdInputDescriptionOf,
  UK_COMMON_HOUSEHOLD_INPUTS,
} from '@/components/flagship/report/household/householdPickerInputs';
import {
  describesAHousehold,
  householdVariableGroupOf,
  householdVariableSubgroupOf,
} from '@/libs/flagship/householdVariableGroups';
import { Household } from '@/models/Household';
import metadataReducer from '@/reducers/metadataReducer';
import { getInputVariables, type VariableInfo } from '@/utils/VariableResolver';

const benefits = {
  state_pension_reported: 'State Pension',
  jsa_contrib_reported: "New Style Jobseeker's Allowance",
  esa_contrib_reported: 'New Style Employment and Support Allowance',
  maternity_allowance_reported: 'Maternity Allowance',
  bsp_reported: 'Bereavement Support Payment',
  widowed_parents_allowance_reported: "Widowed Parent's Allowance",
  war_widows_pension_reported: "War Widow's or Widower's Pension",
  iidb_reported: 'Industrial Injuries Disablement Benefit',
  afcs_reported: 'Armed Forces Compensation Scheme or War Disablement Pension',
  incapacity_benefit_reported: 'Incapacity Benefit',
  council_tax_benefit_reported: 'Council Tax Reduction already received',
};
const total = 'capital_gains_before_response';
const offered = { ...benefits, [total]: 'Capital gains, total for the year' };
const parts = {
  capital_gains_residential_property: 'Residential property gains, part of the total',
  capital_gains_carried_interest: 'Carried interest, part of the total',
  capital_gains_badr: 'Gains with Business Asset Disposal Relief, part of the total',
};
const hidden = [
  'income_support_reported',
  'jsa_income_reported',
  'esa_income_reported',
  'working_tax_credit_reported',
  'child_tax_credit_reported',
  'housing_benefit_reported',
  'universal_credit_reported',
  'pension_credit_reported',
  'child_benefit_reported',
  'winter_fuel_allowance_reported',
  'carers_allowance_reported',
  'sda_reported',
  'ssmg_reported',
  'unknown_reported',
];

function variable(name: string): VariableInfo {
  return {
    name,
    label: name,
    entity: 'person',
    moduleName: '',
    unit: 'currency-GBP',
    valueType: 'float',
    defaultValue: 0,
    isInputVariable: name !== 'state_pension_reported' && name !== 'state_pension',
    hiddenInput: false,
  };
}

const variables = Object.fromEntries(
  [...Object.keys(offered), ...Object.keys(parts), ...hidden, 'state_pension'].map((name) => [
    name,
    variable(name),
  ])
);

async function openPicker() {
  const year = '2026';
  const onChange = vi.fn();
  const user = userEvent.setup();
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentCountry: 'uk',
        variables: variables as any,
        entities: { person: { plural: 'people', is_person: true } } as any,
      },
    },
  });
  function Builder() {
    const [household, setHousehold] = useState(() => Household.starter('uk', year));
    return (
      <HouseholdBuilderPanel
        household={household}
        countryId="uk"
        year={year}
        onChange={(next) => {
          setHousehold(next);
          onChange(next);
        }}
      />
    );
  }
  render(
    <Provider store={store}>
      <Builder />
    </Provider>,
    'uk'
  );
  await user.click(screen.getByRole('button', { name: 'Add variable to you' }));
  return { user, onChange, search: screen.getByLabelText('Search inputs') };
}

describe('UK entered benefits and gains', () => {
  test.each(Object.keys(offered))('only UK households can enter %s', (name) => {
    const input = variable(name);
    expect(describesAHousehold(input, 'uk')).toBe(true);
    expect(describesAHousehold(input, 'us')).toBe(false);
    const description = householdInputDescriptionOf('uk')(input);
    if (name === 'state_pension_reported') {
      expect(description).toMatch(/year.*weekly.*52/i);
    } else {
      // The others can be paid for part of a year, so weekly × 52 would overstate them.
      expect(description).toMatch(/year/i);
      expect(description).not.toMatch(/weekly/i);
    }
    if (name === 'state_pension_reported') {
      expect(householdVariableSubgroupOf('uk')(input)).toBe('Retirement');
    } else if (name === total) {
      expect(householdVariableSubgroupOf('uk')(input)).toBe('Investments');
    } else {
      expect(householdVariableGroupOf('uk')(input)).toBe('Benefits and taxes');
    }
  });

  test('only the specified inputs reach the UK search list and none reach the US list', () => {
    const list = (currentCountry: string) =>
      getInputVariables({ currentCountry, variables })
        .filter((input) => describesAHousehold(input, currentCountry))
        .map((input) => input.name);
    for (const name of hidden) {
      expect(describesAHousehold(variable(name), 'uk')).toBe(false);
    }
    expect(list('uk')).toEqual([...Object.keys(offered), ...Object.keys(parts)]);
    expect(list('us')).toEqual(Object.keys(parts));
  });

  test('State Pension follows private pension income in the featured list', () => {
    const names = UK_COMMON_HOUSEHOLD_INPUTS.map((input) => input.name);
    expect(names[names.indexOf('private_pension_income') + 1]).toBe('state_pension_reported');
  });

  test('search finds the displayed names, everyday words and short forms', async () => {
    const { search } = await openPicker();
    const labels = Object.values({ ...offered, ...parts });
    const queries = new Map(labels.map((label) => [label, label]));
    queries.set('JSA', benefits.jsa_contrib_reported);
    queries.set('ESA', benefits.esa_contrib_reported);
    queries.set('IIDB', benefits.iidb_reported);
    queries.set('CTR', benefits.council_tax_benefit_reported);
    queries.set('Council Tax Support', benefits.council_tax_benefit_reported);
    queries.set('war disablement', benefits.afcs_reported);
    for (const [value, name] of queries) {
      fireEvent.change(search, { target: { value } });
      expect(screen.getByRole('option', { name })).toBeInTheDocument();
    }
  });

  test.each([
    ['state_pension_reported', 'state pension', benefits.state_pension_reported, '12,547.60'],
    [total, 'capital gains total', offered[total], '50,000'],
  ])('entering %s stores the amount for you in 2026', async (name, query, label, amount) => {
    const { user, search, onChange } = await openPicker();
    await user.type(search, query);
    await user.click(screen.getByRole('option', { name: label }));
    const field = screen.getByLabelText(`${label}, you`);
    await user.clear(field);
    await user.type(field, amount);
    await user.tab();
    const household: Household = onChange.mock.lastCall![0];
    expect(household.getPersonVariableAtYear('you', name, '2026')).toBe(
      Number(amount.replace(',', ''))
    );
  });
});
