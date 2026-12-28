import { describe, expect, test } from 'vitest';
import { suggestedHouseholdInputs } from '@/libs/flagship/householdSuggestions';
import {
  loadParameterDependencies,
  type ParameterDependencyMap,
} from '@/libs/flagship/parameterDependencies';
import {
  UK_CHILD_ELEMENT_PATH,
  UK_EMPLOYEE_NI_MAIN_RATE_PATH,
  UK_HOUSEHOLD_INPUT_NAMES,
} from '@/tests/fixtures/components/flagship/report/householdSuggestionMocks';

const MAP = {
  generatedAt: '',
  model: {} as ParameterDependencyMap['model'],
  variablesCalculated: 0,
  variablesFailed: 0,
  readers: { 'gov.usda.snap.emergency_allotment': ['snap_emergency_allotment'] },
  consumers: {
    snap_emergency_allotment: ['snap'],
    snap_normal_allotment: ['snap_emergency_allotment'],
    snap_net_income: ['snap_normal_allotment'],
    housing_cost: ['snap_net_income'],
    rent: ['housing_cost'],
    childcare_expenses: ['snap_net_income'],
    household_weight: ['snap_net_income'],
    snap_reported: ['snap_net_income'],
    takes_up_snap_if_eligible: ['snap_net_income'],
    employment_income: ['snap_net_income', 'income_tax'],
    snap: ['household_benefits'],
    household_benefits: ['household_net_income'],
    capital_gains: ['household_net_income'],
  },
} as unknown as ParameterDependencyMap;

const INPUTS = new Set([
  'rent',
  'childcare_expenses',
  'employment_income',
  'capital_gains',
  'household_weight',
  'snap_reported',
  'takes_up_snap_if_eligible',
]);

describe('suggestedHouseholdInputs', () => {
  test('given a SNAP parameter then the inputs SNAP reads lead, nearest first', () => {
    expect(
      suggestedHouseholdInputs(['gov.usda.snap.emergency_allotment.allowed'], MAP, INPUTS, 'us')
    ).toEqual(['childcare_expenses', 'employment_income', 'rent']);
  });

  test('given inputs only downstream of the change then they are not suggested', () => {
    expect(
      suggestedHouseholdInputs(['gov.usda.snap.emergency_allotment.allowed'], MAP, INPUTS, 'us')
    ).not.toContain('capital_gains');
  });

  test('given weights, reported amounts and take-up inputs then they are not suggested', () => {
    const suggested = suggestedHouseholdInputs(
      ['gov.usda.snap.emergency_allotment.allowed'],
      MAP,
      INPUTS,
      'us'
    );
    expect(suggested).not.toContain('household_weight');
    expect(suggested).not.toContain('snap_reported');
    expect(suggested).not.toContain('takes_up_snap_if_eligible');
  });

  test('given a parameter the map does not trace then nothing is suggested', () => {
    expect(suggestedHouseholdInputs(['gov.irs.unknown'], MAP, INPUTS, 'us')).toEqual([]);
  });

  test('given a state prefix then it is a US state program only in the US', () => {
    const map = {
      ...MAP,
      consumers: { ...MAP.consumers, in_FE: ['snap_net_income'] },
    } as ParameterDependencyMap;
    const inputs = new Set([...INPUTS, 'in_FE']);
    const paths = ['gov.usda.snap.emergency_allotment.allowed'];

    expect(suggestedHouseholdInputs(paths, map, inputs, 'us')).not.toContain('in_FE');
    expect(suggestedHouseholdInputs(paths, map, inputs, 'uk')).toContain('in_FE');
  });

  test('given a limit then only that many are suggested', () => {
    expect(
      suggestedHouseholdInputs(['gov.usda.snap.emergency_allotment.allowed'], MAP, INPUTS, 'us', {
        limit: 1,
      })
    ).toEqual(['childcare_expenses']);
  });
});

describe('suggestedHouseholdInputs without a country', () => {
  test('given no country then the call does not type-check, so no country is read as the US', () => {
    expect(
      // @ts-expect-error Every caller names the household's country.
      suggestedHouseholdInputs(['gov.usda.snap.emergency_allotment.allowed'], MAP, INPUTS)
    ).toBeDefined();
  });
});

describe('suggestedHouseholdInputs for the UK', () => {
  test("given a change to Universal Credit's child element then a child's age and childcare lead", async () => {
    const map = await loadParameterDependencies('uk');

    const suggested = suggestedHouseholdInputs(
      [UK_CHILD_ELEMENT_PATH],
      map,
      UK_HOUSEHOLD_INPUT_NAMES,
      'uk'
    );

    expect(suggested).toContain('age');
    expect(suggested).toContain('childcare_expenses');
  });

  test('given a change to the employee National Insurance main rate then earnings and age are suggested', async () => {
    const map = await loadParameterDependencies('uk');

    const suggested = suggestedHouseholdInputs(
      [UK_EMPLOYEE_NI_MAIN_RATE_PATH],
      map,
      UK_HOUSEHOLD_INPUT_NAMES,
      'uk'
    );

    expect(suggested).toContain('employment_income');
    // policyengine-uk's own input for earnings, which employment_income adds up.
    expect(suggested).toContain('employment_income_before_lsr');
    expect(suggested).toContain('age');
  });
});
