import { describe, expect, test } from 'vitest';
import { TEST_COUNTRIES } from '@/tests/fixtures/constants';
import { DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS } from '@/tests/fixtures/pages/report-output/reproduce-in-python/reproducibilityMocks';
import {
  EXPECTED_COLAB_LINKS,
  V2_POLICIES_BOTH_CUSTOM,
  V2_POLICIES_EMPTY,
  V2_POLICIES_WITH_REFORM,
} from '@/tests/fixtures/utils/reproducibilityCodeMocks';
import {
  convertPoliciesToV1Format,
  getColabLink,
  getHouseholdReproducibilityCode,
  sanitizeStringToPython,
} from '@/utils/reproducibilityCode';

describe('reproducibilityCode', () => {
  describe('sanitizeStringToPython', () => {
    test('given JavaScript literals inside quoted names and values then preserves their spelling', () => {
      expect(
        sanitizeStringToPython('{"true-null-key": "false and \\"true\\"", "enabled": true}')
      ).toBe('{"true-null-key": "false and \\"true\\"", "enabled": True}');
    });
    test('given string with true then converts to Python True', () => {
      // Given
      const input = '{"enabled": true}';

      // When
      const result = sanitizeStringToPython(input);

      // Then
      expect(result).toBe('{"enabled": True}');
    });

    test('given string with false then converts to Python False', () => {
      // Given
      const input = '{"enabled": false}';

      // When
      const result = sanitizeStringToPython(input);

      // Then
      expect(result).toBe('{"enabled": False}');
    });

    test('given string with null then converts to Python None', () => {
      // Given
      const input = '{"value": null}';

      // When
      const result = sanitizeStringToPython(input);

      // Then
      expect(result).toBe('{"value": None}');
    });

    test('given string with Infinity then converts to np.inf', () => {
      // Given
      const input = '{"threshold": "Infinity"}';

      // When
      const result = sanitizeStringToPython(input);

      // Then
      expect(result).toBe('{"threshold": np.inf}');
    });

    test('given string with negative Infinity then converts to -np.inf', () => {
      // Given
      const input = '{"threshold": "-Infinity"}';

      // When
      const result = sanitizeStringToPython(input);

      // Then
      expect(result).toBe('{"threshold": -np.inf}');
    });

    test('given string with multiple JS values then converts all to Python', () => {
      // Given
      const input = '{"a": true, "b": false, "c": null}';

      // When
      const result = sanitizeStringToPython(input);

      // Then
      expect(result).toBe('{"a": True, "b": False, "c": None}');
    });
  });

  describe('getColabLink', () => {
    test('given US country then returns US Colab link', () => {
      // When
      const result = getColabLink(TEST_COUNTRIES.US);

      // Then
      expect(result).toBe(EXPECTED_COLAB_LINKS.US);
    });

    test('given UK country then returns UK Colab link', () => {
      // When
      const result = getColabLink(TEST_COUNTRIES.UK);

      // Then
      expect(result).toBe(EXPECTED_COLAB_LINKS.UK);
    });

    test('given unknown country then returns null', () => {
      // When
      const result = getColabLink(TEST_COUNTRIES.CA);

      // Then
      expect(result).toBeNull();
    });
  });

  describe('convertPoliciesToV1Format', () => {
    test('given empty policies array then returns empty baseline and reform', () => {
      // When
      const result = convertPoliciesToV1Format(V2_POLICIES_EMPTY);

      // Then
      expect(result).toEqual({
        baseline: { data: {} },
        reform: { data: {} },
      });
    });

    test('given undefined policies then returns empty baseline and reform', () => {
      // When
      const result = convertPoliciesToV1Format(undefined);

      // Then
      expect(result).toEqual({
        baseline: { data: {} },
        reform: { data: {} },
      });
    });

    test('given policies with reform then converts to v1 format', () => {
      // When
      const result = convertPoliciesToV1Format(V2_POLICIES_WITH_REFORM);

      // Then
      expect(result.baseline.data).toEqual({});
      expect(result.reform.data).toEqual({
        'gov.irs.credits.ctc.amount.base': {
          '2024-01-01.2100-12-31': 3000,
        },
      });
    });

    test('given policies with both baseline and reform then converts both', () => {
      // When
      const result = convertPoliciesToV1Format(V2_POLICIES_BOTH_CUSTOM);

      // Then
      expect(result.baseline.data).toEqual({
        'gov.irs.income.standard_deduction.amount': {
          '2024-01-01.2100-12-31': 15000,
        },
      });
      expect(result.reform.data).toEqual({
        'gov.irs.credits.ctc.amount.base': {
          '2024-01-01.2100-12-31': 3000,
        },
      });
    });
  });
});

describe('getHouseholdReproducibilityCode with a pandas DataFrame (issue #1095)', () => {
  const reproduction = DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS.simulations[0];
  const year = Number(DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS.year);

  test('given a point calculation then a DataFrame of the household results follows the code', () => {
    const code = getHouseholdReproducibilityCode(TEST_COUNTRIES.US, reproduction, year, {
      includeDataFrame: true,
    }).join('\n');

    expect(code).toContain('import pandas as pd');
    expect(code).toContain(
      'variables = ["household_net_income", "household_market_income", "household_tax", "household_benefits"]'
    );
    expect(code).toContain(
      `"value": [float(simulation.calculate(variable, ${year}).sum()) for variable in variables],`
    );
    expect(code.trimEnd().endsWith('print(df)')).toBe(true);
  });

  test('given an earnings variation then the DataFrame has one row per earnings level, ready to chart', () => {
    const code = getHouseholdReproducibilityCode(TEST_COUNTRIES.US, reproduction, year, {
      earningVariation: true,
      includeDataFrame: true,
    }).join('\n');

    expect(code).toContain('axes');
    expect(code).toContain(
      `"employment_income": simulation.calculate("employment_income", ${year}, map_to="household"),`
    );
    expect(code).toContain(
      `"household_net_income": simulation.calculate("household_net_income", ${year}),`
    );
  });

  test('given no DataFrame asked for then the code is as before', () => {
    const code = getHouseholdReproducibilityCode(TEST_COUNTRIES.US, reproduction, year, {
      earningVariation: true,
    }).join('\n');

    expect(code).toContain('# Reform earning variation');
    expect(code).not.toContain('pandas');
  });
});
