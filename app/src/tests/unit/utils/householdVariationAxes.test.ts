import { describe, expect, test } from 'vitest';
import { Household } from '@/models/Household';
import {
  US_SINGLE_PARENT_V2_BODY,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { MetadataState } from '@/types/metadata';
import { householdHoldsVariable } from '@/utils/householdCalculationOutput';
import {
  buildHouseholdVariationAxes,
  getHouseholdVariationIndexForEarnings,
  getHouseholdVariationMaxEarnings,
  HOUSEHOLD_VARIATION_POINT_COUNT,
  v2EarningsVariationAxes,
  valueAtOwnEarnings,
} from '@/utils/householdVariationAxes';

const YEAR = '2026';

describe('buildHouseholdVariationAxes', () => {
  test('varies the requested person instead of defaulting to object order', () => {
    const household = Household.fromAppInput({
      id: 'variation-household',
      countryId: 'us',
      householdData: {
        people: {
          spouse: {
            employment_income: { [YEAR]: 60000 },
          },
          filer: {
            employment_income: { [YEAR]: 45000 },
          },
        },
      },
    });

    const result = buildHouseholdVariationAxes(household, YEAR, 'filer');

    expect(result.people.filer.employment_income?.[YEAR]).toBeNull();
    expect(result.people.spouse.employment_income?.[YEAR]).toBe(60000);
    expect(result.axes[0][0].count).toBe(HOUSEHOLD_VARIATION_POINT_COUNT);
  });
});

describe('getHouseholdVariationIndexForEarnings', () => {
  test('maps earnings back to the nearest variation index', () => {
    expect(getHouseholdVariationIndexForEarnings(0, 200000)).toBe(0);
    expect(getHouseholdVariationIndexForEarnings(200000, 200000)).toBe(
      HOUSEHOLD_VARIATION_POINT_COUNT - 1
    );
    expect(getHouseholdVariationIndexForEarnings(100000, 200000)).toBe(200);
  });
});

describe('getHouseholdVariationMaxEarnings', () => {
  test('given low earnings then the range reaches the 200,000 floor', () => {
    expect(getHouseholdVariationMaxEarnings(50_000)).toBe(200_000);
  });

  test('given earnings above half the floor then the range reaches twice the earnings', () => {
    expect(getHouseholdVariationMaxEarnings(150_000)).toBe(300_000);
  });
});

describe('v2EarningsVariationAxes', () => {
  test('given a stored household and its head then the earnings axis varies that person, by position', () => {
    // When
    const axes = v2EarningsVariationAxes(
      US_SINGLE_PARENT_V2_BODY.household_data,
      V2_CODEC_YEAR,
      'your first dependent'
    );

    // Then
    expect(axes).toEqual([
      [
        {
          name: 'employment_income',
          period: V2_CODEC_YEAR,
          min: 0,
          max: 200_000,
          count: HOUSEHOLD_VARIATION_POINT_COUNT,
          index: 1,
        },
      ],
    ]);
  });

  test('given no head then the axis varies "you", wherever they are stored, up to twice their earnings', () => {
    // Given: "you" stored second, after the dependent
    const [you, dependent] = US_SINGLE_PARENT_V2_BODY.household_data.people;
    const document = {
      ...US_SINGLE_PARENT_V2_BODY.household_data,
      people: [
        dependent,
        { ...you, values: { ...you.values, employment_income: { 2026: 150_000 } } },
      ],
    };

    // When
    const [[axis]] = v2EarningsVariationAxes(document, V2_CODEC_YEAR, null);

    // Then
    expect(axis).toMatchObject({ max: 300_000, index: 1 });
  });
});

describe('valueAtOwnEarnings', () => {
  /** Two household variables: net income, which the household's own calculation holds, and its taxes, which it lacks. */
  const MARKER_METADATA = {
    variables: {
      household_net_income: { entity: 'household', label: 'Net income' },
      household_tax: { entity: 'household', label: 'Taxes' },
    },
    entities: {
      person: { plural: 'people' },
      household: { plural: 'households' },
    },
  } as unknown as MetadataState;

  /** A household calculated for the Household tab alone: net income, but not its taxes. */
  const CALCULATED_FOR_THE_TAB = {
    countryId: 'us',
    householdData: {
      people: { you: { age: { [YEAR]: 30 } } },
      households: {
        'your household': { members: ['you'], household_net_income: { [YEAR]: 40000 } },
      },
    },
  } as unknown as HouseholdCalculationOutput;

  test("given a household calculated without the charted variable then the value at its own earnings is the variation's nearest point", () => {
    expect(
      valueAtOwnEarnings(
        'household_tax',
        YEAR,
        CALCULATED_FOR_THE_TAB,
        [100, 200, 300],
        1,
        MARKER_METADATA
      )
    ).toBe(200);
  });

  test('given a person’s variable the household holds then it is held, and one held as null is not', () => {
    // Given
    const metadata = {
      ...MARKER_METADATA,
      variables: { ...MARKER_METADATA.variables, age: { entity: 'person', label: 'Age' } },
    } as unknown as MetadataState;
    const withNullTaxes = {
      ...CALCULATED_FOR_THE_TAB,
      householdData: {
        ...CALCULATED_FOR_THE_TAB.householdData,
        households: {
          'your household': { members: ['you'], household_tax: { [YEAR]: null } },
        },
      },
    } as unknown as HouseholdCalculationOutput;

    // Then
    expect(householdHoldsVariable('age', YEAR, CALCULATED_FOR_THE_TAB, metadata)).toBe(true);
    expect(householdHoldsVariable('household_tax', YEAR, withNullTaxes, metadata)).toBe(false);
  });

  test('given a tax unit variable the household holds under the group name the API answers with then the value at its own earnings is its own', () => {
    // Given
    const metadata = {
      variables: {
        ...MARKER_METADATA.variables,
        adjusted_gross_income: { entity: 'tax_unit', label: 'Adjusted gross income' },
      },
      entities: { ...MARKER_METADATA.entities, tax_unit: { plural: 'tax_units' } },
    } as unknown as MetadataState;
    // API v1 and API v2 answer with API v1's group names ("tax_units").
    const calculatedWithIncome = {
      ...CALCULATED_FOR_THE_TAB,
      householdData: {
        ...CALCULATED_FOR_THE_TAB.householdData,
        tax_units: {
          'your tax unit': { members: ['you'], adjusted_gross_income: { [YEAR]: 52000 } },
        },
      },
    } as unknown as HouseholdCalculationOutput;

    // Then
    expect(
      householdHoldsVariable('adjusted_gross_income', YEAR, calculatedWithIncome, metadata)
    ).toBe(true);
    expect(
      valueAtOwnEarnings(
        'adjusted_gross_income',
        YEAR,
        calculatedWithIncome,
        [100, 200, 300],
        1,
        metadata
      )
    ).toBe(52000);
  });

  test('given a household calculated with the charted variable then the value at its own earnings is its own', () => {
    expect(
      valueAtOwnEarnings(
        'household_net_income',
        YEAR,
        CALCULATED_FOR_THE_TAB,
        [100, 200, 300],
        1,
        MARKER_METADATA
      )
    ).toBe(40000);
  });
});
