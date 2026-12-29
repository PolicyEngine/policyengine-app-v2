import { describe, expect, test } from 'vitest';
import {
  HIGHLIGHTED_STATE_OPTIONS,
  HOUSEHOLD_SIZE_OPTIONS,
  householdCard,
  householdChanges,
  householdColours,
  householdIncomes,
  householdSizes,
  unchangedShares,
  type HouseholdColourChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import {
  FEW_HOUSEHOLDS,
  fewSurveyHouseholds,
  nationalSurveyHouseholds,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

const HOUSEHOLDS = fewSurveyHouseholds();

/** The legend's label for each household's colour, in the households' order. */
function labelsOf(
  choice: HouseholdColourChoice,
  households = HOUSEHOLDS,
  highlightedState = 'TX'
): string[] {
  const { classes, classOf } = householdColours(households, choice, highlightedState);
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
    const { classes } = householdColours(HOUSEHOLDS, 'decile', 'TX');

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
    const { classes } = householdColours(householdWithIncomes(1, 1), 'decile', 'TX');

    // Then
    expect(classes.map(({ label }) => label)).not.toContain('Negative income');
  });

  test.each([
    { code: 'TX', name: 'Texas', household: 4 },
    { code: 'DC', name: 'District of Columbia', household: 3 },
  ])(
    'given $name highlighted then its households have its colour, and all others are grey',
    ({ code, name, household }) => {
      // When
      const labels = labelsOf('state', HOUSEHOLDS, code);

      // Then
      const expected = Array(HOUSEHOLDS.household_count).fill('All other households');
      expected[household] = name;
      expect(labels).toEqual(expected);
    }
  );

  test('given a district of no state then its household is among the others, and its card says it is unknown', () => {
    // Given
    const households = fewSurveyHouseholds({
      congressional_district_geoid: [0, ...HOUSEHOLDS.congressional_district_geoid.slice(1)],
    });

    // Then
    expect(labelsOf('state', households)[0]).toBe('All other households');
    expect(householdCard(households, 0)).toContainEqual({ label: 'District', value: 'Unknown' });
  });

  test.each<[HouseholdColourChoice, string[]]>([
    ['change', ['No change']],
    ['state', ['All other households']],
    ['decile', []],
    ['people', []],
  ])('given %s then the households drawn under the others are %j', (choice, expected) => {
    // When
    const { classes } = householdColours(HOUSEHOLDS, choice, 'TX');

    // Then
    expect(classes.filter(({ isBackground }) => isBackground).map(({ label }) => label)).toEqual(
      expected
    );
  });

  test('given people in the household then five or more share a colour', () => {
    expect(labelsOf('people')).toEqual(['4', '1', '2', '3', '5 or more', '1', '5 or more']);
  });

  test.each<HouseholdColourChoice>(['change', 'decile', 'state', 'people'])(
    'given %s then no two of its colours are the same',
    (choice) => {
      // When
      const { classes } = householdColours(HOUSEHOLDS, choice, 'TX');

      // Then
      expect(new Set(classes.map(({ colour }) => colour)).size).toBe(classes.length);
    }
  );
});

describe('householdChanges', () => {
  test('given the households then each has its change as a percentage of its net income before the reform', () => {
    // When
    const { percents } = householdChanges(HOUSEHOLDS);

    // Then
    expect(percents[FEW_HOUSEHOLDS.gainsALot]).toBeCloseTo(10, 1);
    expect(percents[FEW_HOUSEHOLDS.losesALittle]).toBeCloseTo(-0.83, 2);
    expect(percents[FEW_HOUSEHOLDS.losesALot]).toBeCloseTo(-11.11, 2);
  });

  test('given the households then each has its decile’s column, and one with a negative net income none', () => {
    // When
    const { columns } = householdChanges(HOUSEHOLDS);

    // Then
    expect([...columns]).toEqual([0, 4, 9, 6, 2, -1, 7]);
  });

  test('given a negative net income that changes then the household still has no column', () => {
    // Given
    const households = { ...householdWithIncomes(-5_000, -4_000), household_income_decile: [-1] };

    // Then
    expect([...householdChanges(households).columns]).toEqual([-1]);
  });

  test.each([
    { after: 100_100, percent: 0 },
    { after: 99_901, percent: 0 },
    { after: 100_101, percent: 0.101 },
    { after: 99_900, percent: -0.1 },
  ])(
    'given 100,000 dollars before the reform and $after after it then the percentage is $percent, as .py counts up to 0.1% as no change',
    ({ after, percent }) => {
      const { percents } = householdChanges(householdWithIncomes(100_000, after));
      expect(percents[0]).toBeCloseTo(percent, 9);
    }
  );

  test('given no net income before the reform then the change is taken from $1, as .py does', () => {
    expect(householdChanges(householdWithIncomes(0, 30)).percents[0]).toBe(3_000);
  });
});

describe('unchangedShares', () => {
  test.each(HOUSEHOLD_SIZE_OPTIONS)(
    'given the size $label then each decile’s share with no change and its households that change add up to the whole decile',
    ({ value: size }) => {
      // Given
      const households = nationalSurveyHouseholds();
      const changes = householdChanges(households);
      const sizes = householdSizes(households, size);

      // When
      const shares = unchangedShares(households, changes, sizes);

      // Then
      shares.forEach((share, column) => {
        const sizeOf = (isCounted: (household: number) => boolean) =>
          sizes.reduce((total, one, household) => total + (isCounted(household) ? one : 0), 0);
        const changed = sizeOf(
          (household) => changes.columns[household] === column && changes.percents[household] !== 0
        );
        const whole = sizeOf(
          (household) => households.household_income_decile[household] === column + 1
        );
        expect(changed).toBeGreaterThan(0);
        expect((share ?? 0) + changed / whole).toBeCloseTo(1, 9);
      });
    }
  );

  test('given a decile’s households then its share is by their sizes, and a decile of no size has none', () => {
    // Given
    const households = fewSurveyHouseholds({
      household_income_decile: [1, 1, 1, 7, 7, -1, 8],
      household_weight: [100, 100, 600, 800, 200, 50, 0],
    });

    // When
    const shares = unchangedShares(
      households,
      householdChanges(households),
      households.household_weight
    );

    // Then
    expect(shares[0]).toBeCloseTo(0.75, 5);
    expect(shares[6]).toBe(0);
    expect(shares[7]).toBeNull();
    expect(shares).toHaveLength(10);
  });
});

describe('HIGHLIGHTED_STATE_OPTIONS', () => {
  test('given the states then each is listed once by its full name, in alphabetical order', () => {
    // When
    const names = HIGHLIGHTED_STATE_OPTIONS.map(({ label }) => label);

    // Then
    expect(new Set(names).size).toBe(51);
    expect(names).toEqual([...names].sort((left, right) => left.localeCompare(right)));
    expect(names.slice(0, 4)).toEqual(['Alabama', 'Alaska', 'Arizona', 'Arkansas']);
    expect(names.filter((name) => name.length <= 2)).toEqual([]);
  });
});

describe('householdCard', () => {
  test('given a household that gains then the card has each of its values', () => {
    expect(cardOf(FEW_HOUSEHOLDS.gainsALot)).toEqual({
      'Households represented': '2,400',
      People: '4',
      District: 'California 12',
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

  test.each([
    { before: 0, after: 1_200, change: '+$1,200 (+120,000.0%)' },
    { before: 0.5, after: 100.5, change: '+$100 (+10,000.0%)' },
    { before: 100, after: 100.4, change: '$0 (+0.4%)' },
    { before: 100, after: 99.6, change: '$0 (−0.4%)' },
  ])(
    'given net incomes of $before before the reform and $after after it then the share is the one that the household is placed by',
    ({ before, after, change }) => {
      // Given
      const households = householdWithIncomes(before, after);

      // Then
      expect(cardOf(0, households).Change).toBe(change);
    }
  );

  test('given a state with one district, or DC, then the card names no district number', () => {
    expect(cardOf(FEW_HOUSEHOLDS.noChange).District).toBe('Alaska At-Large');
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
