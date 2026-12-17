import { describe, expect, test } from 'vitest';
import { householdAmountInputs, householdFromExample } from '@/libs/flagship/householdReport';
import {
  GA_EXAMPLE_YEAR,
  MEDIAN_FAMILY_EXAMPLE,
} from '@/tests/fixtures/components/flagship/report/householdExamplesMocks';
import { HOUSEHOLD_WITH_TIPS } from '@/tests/fixtures/libs/flagship/householdReportMocks';

const EXAMPLE_YEAR = String(GA_EXAMPLE_YEAR);
const EARLIER_REPORT_YEAR = '2026';

describe('householdAmountInputs', () => {
  test('given a household with tip income then its amounts are listed, but not the earnings the chart varies, age, or amounts left at zero', () => {
    expect(householdAmountInputs(HOUSEHOLD_WITH_TIPS)).toEqual(['tip_income']);
  });
});

describe('householdFromExample', () => {
  test('given a stored example then the builder opens it with its people, names and state', () => {
    // When
    const household = householdFromExample(MEDIAN_FAMILY_EXAMPLE.household, {
      countryId: 'us',
      exampleYear: GA_EXAMPLE_YEAR,
      year: EXAMPLE_YEAR,
    })!;

    // Then
    expect({
      people: household.personNames,
      composition: household.deriveBuilderComposition(EXAMPLE_YEAR),
      earnings: household.getPersonVariableAtYear(
        'your partner',
        'employment_income',
        EXAMPLE_YEAR
      ),
      state: (household.householdData.households?.['your household'] as any)?.state_name,
    }).toEqual({
      people: ['you', 'your partner', 'your first dependent', 'your second dependent'],
      composition: expect.objectContaining({ maritalStatus: 'married', numChildren: 2 }),
      earnings: 35_000,
      state: { [EXAMPLE_YEAR]: 'GA' },
    });
  });

  test('given a US example then it starts on national poverty thresholds, as a new household does', () => {
    const household = householdFromExample(MEDIAN_FAMILY_EXAMPLE.household, {
      countryId: 'us',
      exampleYear: GA_EXAMPLE_YEAR,
      year: EXAMPLE_YEAR,
    });

    expect(household?.spm).toEqual({ geography_kind: 'national' });
  });

  test('given a report in another year then the inputs move to the report year', () => {
    // When
    const household = householdFromExample(MEDIAN_FAMILY_EXAMPLE.household, {
      countryId: 'us',
      exampleYear: GA_EXAMPLE_YEAR,
      year: EARLIER_REPORT_YEAR,
    })!;

    // Then
    expect([
      household.getPersonVariableAtYear('you', 'employment_income', EARLIER_REPORT_YEAR),
      household.getPersonVariableAtYear('your first dependent', 'age', EARLIER_REPORT_YEAR),
      household.getPersonVariableAtYear('you', 'employment_income', EXAMPLE_YEAR),
    ]).toEqual([50_000, 4, undefined]);
  });

  test.each([
    ['nothing', undefined],
    ['no people', { people: {} }],
    [
      'a group naming someone not in it',
      { people: { you: {} }, tax_units: { t: { members: ['x'] } } },
    ],
    ['an entity the model lacks', { people: { you: {} }, counties: {} }],
  ])('given %s then the builder has nothing to open', (_case, situation) => {
    expect(
      householdFromExample(situation, { countryId: 'us', exampleYear: 2027, year: EXAMPLE_YEAR })
    ).toBeNull();
  });
});
