import { describe, expect, test } from 'vitest';
import {
  householdCard,
  householdColours,
  householdIncomes,
  householdSizes,
  type HouseholdColourChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import {
  FEW_HOUSEHOLDS,
  fewSurveyHouseholds,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

const HOUSEHOLDS = fewSurveyHouseholds();

/** The legend's label for each household's colour, in the households' order. */
function labelsOf(choice: HouseholdColourChoice, households = HOUSEHOLDS): string[] {
  const { classes, classOf } = householdColours(households, choice);
  return [...classOf].map((index) => classes[index].label);
}

/** A household's card as label and value pairs. */
const cardOf = (index: number, households = HOUSEHOLDS) =>
  Object.fromEntries(householdCard(households, index).map(({ label, value }) => [label, value]));

/** An answer with one household, with these net incomes. */
const householdWithIncomes = (before: number, after: number) =>
  fewSurveyHouseholds({
    household_count: 1,
    household_weight: [1_000],
    household_count_people: [1],
    congressional_district_geoid: [612],
    household_income_decile: [5],
    baseline_household_net_income: [before],
    reform_household_net_income: [after],
  });

describe('householdIncomes', () => {
  test('given each position then it gives net income before or after the reform', () => {
    expect(householdIncomes(HOUSEHOLDS, 'before')).toEqual(
      HOUSEHOLDS.baseline_household_net_income
    );
    expect(householdIncomes(HOUSEHOLDS, 'after')).toEqual(HOUSEHOLDS.reform_household_net_income);
  });
});

describe('householdSizes', () => {
  test('given households represented then each household’s size is its weight', () => {
    expect([...householdSizes(HOUSEHOLDS, 'households')]).toEqual(HOUSEHOLDS.household_weight);
  });

  test('given people represented then each household’s size is its weight times its people', () => {
    // When
    const sizes = [...householdSizes(HOUSEHOLDS, 'people')];

    // Then
    expect(sizes[FEW_HOUSEHOLDS.gainsALot]).toBeCloseTo(9_601.6, 6);
    expect(sizes[FEW_HOUSEHOLDS.losesALot]).toBe(8_400);
    expect(sizes[FEW_HOUSEHOLDS.representsNobody]).toBe(0);
  });

  test('given all the same then every household has one size', () => {
    expect(new Set(householdSizes(HOUSEHOLDS, 'same'))).toEqual(new Set([1]));
  });
});

describe('householdColours', () => {
  test('given change in net income then each household is in the winners and losers chart’s group', () => {
    expect(labelsOf('change')).toEqual([
      'Gain more than 5%',
      'Gain less than 5%',
      'No change',
      'Loss less than 5%',
      'Loss more than 5%',
      'No change',
      'No change',
    ]);
  });

  test.each([
    { after: 105_000, label: 'Gain less than 5%' },
    { after: 105_001, label: 'Gain more than 5%' },
    { after: 100_100, label: 'No change' },
    { after: 100_101, label: 'Gain less than 5%' },
    { after: 99_901, label: 'No change' },
    { after: 99_900, label: 'Loss less than 5%' },
    { after: 95_001, label: 'Loss less than 5%' },
    { after: 95_000, label: 'Loss more than 5%' },
  ])(
    'given $100,000 before and $$after after then the household is in "$label", as .py groups it',
    ({ after, label }) => {
      expect(labelsOf('change', householdWithIncomes(100_000, after))).toEqual([label]);
    }
  );

  test('given a negative net income before the reform then a gain is still a gain', () => {
    expect(labelsOf('change', householdWithIncomes(-2_000, -1_500))).toEqual(['Gain more than 5%']);
  });

  test('given income decile then each household has its decile, and a negative income has none', () => {
    // When
    const { classes } = householdColours(HOUSEHOLDS, 'decile');

    // Then
    expect(labelsOf('decile')).toEqual(['1', '5', '10', '7', '3', 'Negative income', '8']);
    expect(classes.map(({ label }) => label)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
      'Negative income',
    ]);
  });

  test('given no negative incomes then the decile legend leaves them out', () => {
    // When
    const { classes } = householdColours(householdWithIncomes(1, 1), 'decile');

    // Then
    expect(classes.map(({ label }) => label)).not.toContain('Negative income');
  });

  test('given state then each household’s colour is the one whose states include its own', () => {
    // When
    const labels = labelsOf('state').map((label) => label.split(', '));

    // Then
    const states = ['CA', 'NY', 'AK', 'DC', 'TX', 'FL', 'WA'];
    states.forEach((state, index) => expect(labels[index]).toContain(state));
  });

  test('given state then the legend names each state and DC once', () => {
    // When
    const { classes } = householdColours(HOUSEHOLDS, 'state');

    // Then
    const states = classes.flatMap(({ label }) => label.split(', '));
    expect(states).toHaveLength(51);
    expect(new Set(states).size).toBe(51);
  });

  test('given a district of no state then its household is grey, as unknown', () => {
    // Given
    const households = fewSurveyHouseholds({
      congressional_district_geoid: [0, ...HOUSEHOLDS.congressional_district_geoid.slice(1)],
    });

    // When
    const { classes, classOf } = householdColours(households, 'state');

    // Then
    expect(classes.at(-1)?.label).toBe('Unknown');
    expect(classOf[0]).toBe(classes.length - 1);
    expect(householdColours(HOUSEHOLDS, 'state').classes.at(-1)?.label).not.toBe('Unknown');
    expect(householdCard(households, 0)).toContainEqual({ label: 'District', value: 'Unknown' });
  });

  test('given people in the household then five or more share a colour', () => {
    expect(labelsOf('people')).toEqual(['4', '1', '2', '3', '5 or more', '1', '5 or more']);
  });

  test.each<HouseholdColourChoice>(['change', 'decile', 'state', 'people'])(
    'given %s then no two of its colours are the same',
    (choice) => {
      // When
      const { classes } = householdColours(HOUSEHOLDS, choice);

      // Then
      expect(new Set(classes.map(({ colour }) => colour)).size).toBe(classes.length);
    }
  );
});

describe('householdCard', () => {
  test('given a household that gains then the card has each of its values', () => {
    expect(cardOf(FEW_HOUSEHOLDS.gainsALot)).toEqual({
      'Households represented': '2,400',
      People: '4',
      District: 'California, district 12',
      'Net income before the reform': '$20,000',
      'Net income after the reform': '$22,001',
      Change: '+$2,000 (+10.0%)',
      'Income decile': '1',
    });
  });

  test('given a household that loses then its change has a minus sign', () => {
    expect(cardOf(FEW_HOUSEHOLDS.losesALot).Change).toBe('−$5,000 (−11.1%)');
  });

  test('given no change then the card says so, with no share', () => {
    expect(cardOf(FEW_HOUSEHOLDS.noChange).Change).toBe('$0');
  });

  test('given a very small change then its share is not rounded to nothing', () => {
    expect(cardOf(0, householdWithIncomes(100_000, 100_020)).Change).toBe('+$20 (+<0.1%)');
  });

  test('given a state with one district, or DC, then the card names no district number', () => {
    expect(cardOf(FEW_HOUSEHOLDS.noChange).District).toBe('Alaska, at large');
    expect(cardOf(FEW_HOUSEHOLDS.losesALittle).District).toBe('District of Columbia');
  });

  test('given a negative net income then there is no decile, and a change has no share', () => {
    // When
    const card = cardOf(FEW_HOUSEHOLDS.negativeIncome);

    // Then
    expect(card['Net income before the reform']).toBe('−$5,000');
    expect(card.Change).toBe('$0');
    expect(card['Income decile']).toBe('None (negative income)');
    expect(cardOf(0, householdWithIncomes(-2_000, -1_500)).Change).toBe('+$500');
  });

  test('given a household that represents less than one, or none, then the card tells them apart', () => {
    expect(cardOf(FEW_HOUSEHOLDS.negativeIncome)['Households represented']).toBe('Fewer than 1');
    expect(cardOf(FEW_HOUSEHOLDS.representsNobody)['Households represented']).toBe('0');
  });
});
