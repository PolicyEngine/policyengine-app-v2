import { describe, expect, it } from 'vitest';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import {
  dynamicValues,
  findMatchingSavedDynamic,
  parameterAdjusts,
} from '@/libs/flagship/dynamicMatch';
import {
  US_INCOME_ELASTICITY,
  US_SUBSTITUTION_ELASTICITY,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  INCOME_ELASTICITY_CHANGE,
  OTHER_SAVED_DYNAMIC_ROW_ID,
  SAVED_DYNAMIC_ROW_ID,
  SUBSTITUTION_ELASTICITY_CHANGE,
  V2_DYNAMIC_ID,
} from '@/tests/fixtures/api/savedDynamicMocks';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';

/** Current law for the two elasticities: both 0 since 2013, as in policyengine-us. */
const CURRENT_LAW: Record<string, Record<string, unknown>> = {
  [US_INCOME_ELASTICITY]: { '2013-01-01': 0 },
  [US_SUBSTITUTION_ELASTICITY]: { '2013-01-01': 0 },
};
const currentLaw = (path: string) => CURRENT_LAW[path];

/** The substitution elasticity at its current-law value, as a migrated dynamic may hold it. */
const SUBSTITUTION_ELASTICITY_AT_CURRENT_LAW = {
  name: US_SUBSTITUTION_ELASTICITY,
  values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 0 }],
};

function savedDynamic(overrides: Partial<SavedDynamic>): SavedDynamic {
  return {
    id: SAVED_DYNAMIC_ROW_ID,
    countryId: 'us',
    label: 'Short-run elasticities',
    dynamicId: V2_DYNAMIC_ID,
    parameters: [INCOME_ELASTICITY_CHANGE],
    ...overrides,
  };
}

describe('parameterAdjusts', () => {
  it('given a value that differs from current law then the parameter adjusts the model', () => {
    expect(parameterAdjusts(INCOME_ELASTICITY_CHANGE, CURRENT_LAW[US_INCOME_ELASTICITY])).toBe(
      true
    );
  });

  it("given only current law's value then the parameter changes nothing", () => {
    expect(
      parameterAdjusts(
        SUBSTITUTION_ELASTICITY_AT_CURRENT_LAW,
        CURRENT_LAW[US_SUBSTITUTION_ELASTICITY]
      )
    ).toBe(false);
  });

  it('given no current law to compare with then any value counts', () => {
    expect(parameterAdjusts(SUBSTITUTION_ELASTICITY_AT_CURRENT_LAW, undefined)).toBe(true);
  });
});

describe('findMatchingSavedDynamic', () => {
  it('given a saved dynamic with exactly these values then it is the match', () => {
    // Given
    const saved = [
      savedDynamic({
        id: OTHER_SAVED_DYNAMIC_ROW_ID,
        parameters: [SUBSTITUTION_ELASTICITY_CHANGE],
      }),
      savedDynamic({}),
    ];

    // When
    const match = findMatchingSavedDynamic(saved, [INCOME_ELASTICITY_CHANGE], currentLaw);

    // Then
    expect(match?.id).toBe(SAVED_DYNAMIC_ROW_ID);
  });

  it('given a saved dynamic that also holds a value equal to current law then it still matches', () => {
    // Given
    const saved = [
      savedDynamic({
        parameters: [INCOME_ELASTICITY_CHANGE, SUBSTITUTION_ELASTICITY_AT_CURRENT_LAW],
      }),
    ];

    // When
    const match = findMatchingSavedDynamic(saved, [INCOME_ELASTICITY_CHANGE], currentLaw);

    // Then
    expect(match?.id).toBe(SAVED_DYNAMIC_ROW_ID);
  });

  it('given saved dynamics with other values then none matches', () => {
    // Given
    const saved = [savedDynamic({ parameters: [SUBSTITUTION_ELASTICITY_CHANGE] })];

    // When
    const match = findMatchingSavedDynamic(saved, [INCOME_ELASTICITY_CHANGE], currentLaw);

    // Then
    expect(match).toBeUndefined();
  });

  it('given a saved dynamic whose values could not be read then it never matches', () => {
    // Given
    const saved = [savedDynamic({ parameters: [], parametersUnavailable: true })];

    // When
    const match = findMatchingSavedDynamic(saved, [], currentLaw);

    // Then
    expect(match).toBeUndefined();
  });
});

describe('dynamicValues', () => {
  it('given dynamic parameters set then each becomes its dated values, without those at current law', () => {
    // Given: one value set alone, one with its own dates, one left at current law.
    const dynamics = [
      { path: US_INCOME_ELASTICITY, value: -0.1 },
      {
        path: US_SUBSTITUTION_ELASTICITY,
        value: 0,
        intervals: [{ startDate: '2027-01-01', endDate: '2030-12-31', value: 0.3 }],
      },
      { path: 'gov.simulation.capital_gains_responses.elasticity', value: 0 },
    ];
    const withCapitalGains = (path: string) =>
      path === 'gov.simulation.capital_gains_responses.elasticity'
        ? { '2013-01-01': 0 }
        : currentLaw(path);

    // When
    const values = dynamicValues(dynamics, withCapitalGains, CURRENT_YEAR);

    // Then
    expect(values).toEqual([
      {
        name: US_INCOME_ELASTICITY,
        values: [{ startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: -0.1 }],
      },
      {
        name: US_SUBSTITUTION_ELASTICITY,
        values: [{ startDate: '2027-01-01', endDate: '2030-12-31', value: 0.3 }],
      },
    ]);
  });

  it("given a run in an earlier year then a value set alone holds from 1 January of the run's year", () => {
    // Given
    const dynamics = [{ path: US_INCOME_ELASTICITY, value: -0.1 }];

    // When
    const values = dynamicValues(dynamics, currentLaw, 2024);

    // Then
    expect(values).toEqual([
      {
        name: US_INCOME_ELASTICITY,
        values: [{ startDate: '2024-01-01', endDate: FOREVER, value: -0.1 }],
      },
    ]);
  });
});
