import { describe, expect, test, vi } from 'vitest';
import type { Household } from '@/models/Household';
import { TEST_COUNTRIES } from '@/tests/fixtures/constants';
import { DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS } from '@/tests/fixtures/pages/report-output/reproduce-in-python/reproducibilityMocks';
import { SPM_RECEIPT } from '@/tests/fixtures/spm/spmMocks';
import {
  COMPLEX_HOUSEHOLD,
  EXPECTED_COLAB_LINKS,
  EXPECTED_IMPORTS,
  HOUSEHOLD_WITH_NULLS,
  MULTI_YEAR_HOUSEHOLD,
  POLICY_WITH_INFINITY,
  POLICY_WITH_NEGATIVE_INFINITY,
  POLICY_WITH_STRING_INFINITY,
  REFORM_ONLY_POLICY,
  SIMPLE_HOUSEHOLD,
  TEST_YEARS,
  UK_SIMPLE_HOUSEHOLD,
  V2_POLICIES_BOTH_CUSTOM,
  V2_POLICIES_EMPTY,
  V2_POLICIES_WITH_REFORM,
} from '@/tests/fixtures/utils/reproducibilityCodeMocks';
import {
  convertPoliciesToV1Format,
  getColabLink,
  getHouseholdReproducibilityCode,
  sanitizeStringToPython,
  type HouseholdReproduction,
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

describe('getHouseholdReproducibilityCode household situations', () => {
  function householdCode(
    countryId: string,
    household: Household,
    reproduction: Partial<HouseholdReproduction> = {},
    earningVariation = false
  ): string {
    return getHouseholdReproducibilityCode(
      countryId,
      { role: 'reform', household, policy: {}, modelVersion: '8.1.0', ...reproduction },
      TEST_YEARS.DEFAULT,
      { earningVariation }
    ).join('\n');
  }

  test('given SPM settings then reproduction preserves geography and emits Python None without rewriting strings', () => {
    const spmConfig = {
      geography_kind: 'national',
      forecast_content_sha256: SPM_RECEIPT.forecast_sha256,
      scenario: 'test_null_scenario',
      as_of: null,
    } as const;
    const code = householdCode(
      TEST_COUNTRIES.US,
      SIMPLE_HOUSEHOLD.withSPM({ geography_kind: 'national' }),
      {
        spmConfig,
        spmProvenance: {
          ...SPM_RECEIPT,
          scenario: spmConfig.scenario,
          runtime_versions: { 'policyengine-core': '7.1.0', 'spm-calculator': '6.1.0' },
        },
      }
    );
    expect(code).toContain(
      `spm={"geography_kind": "national", "forecast_content_sha256": "${SPM_RECEIPT.forecast_sha256}", "scenario": "test_null_scenario", "as_of": None}`
    );
    expect(code).not.toContain('"as_of": null');
  });

  test('given US household with empty policy then generates basic simulation code', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD);
    expect(code).toContain(EXPECTED_IMPORTS.US_HOUSEHOLD);
    expect(code).toContain('situation =');
    expect(code).toContain('simulation = Simulation(');
    expect(code).toContain('situation=situation');
    expect(code).toContain('simulation.calculate("household_net_income"');
    expect(code).not.toContain(EXPECTED_IMPORTS.REFORM_IMPORT);
  });

  test('given household simulation then serializes through the Python package boundary', () => {
    const toV1CreationPayloadSpy = vi.spyOn(SIMPLE_HOUSEHOLD, 'toV1CreationPayload');
    const toPythonPackageSpy = vi.spyOn(SIMPLE_HOUSEHOLD, 'toPythonPackage');
    try {
      householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD);
      expect(toPythonPackageSpy).toHaveBeenCalledOnce();
      expect(toV1CreationPayloadSpy).not.toHaveBeenCalled();
    } finally {
      toPythonPackageSpy.mockRestore();
      toV1CreationPayloadSpy.mockRestore();
    }
  });

  test('given UK household then uses policyengine_uk import', () => {
    expect(householdCode(TEST_COUNTRIES.UK, UK_SIMPLE_HOUSEHOLD)).toContain(
      EXPECTED_IMPORTS.UK_HOUSEHOLD
    );
  });

  test('given household with reform policy then includes reform code', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {
      policy: REFORM_ONLY_POLICY.reform.data,
    });
    expect(code).toContain(EXPECTED_IMPORTS.REFORM_IMPORT);
    expect(code).toContain('reform = Reform.from_dict(');
    expect(code).toContain('reform=reform');
  });

  test('given UK policyengine version then installs UK extra before import', () => {
    const code = householdCode(TEST_COUNTRIES.UK, UK_SIMPLE_HOUSEHOLD, {
      policyengineVersion: '3.4.0',
    });
    expect(code).toContain('%pip install "policyengine[uk]==3.4.0"');
    expect(code.indexOf('policyengine[uk]==3.4.0')).toBeLessThan(
      code.indexOf(EXPECTED_IMPORTS.UK_HOUSEHOLD)
    );
  });

  test('given household with earning variation then adds axes', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {}, true);
    expect(code).toContain('axes');
    expect(code).toContain('employment_income');
    expect(code).toContain('count');
    expect(code).toContain('401');
  });

  test('given null requested outputs and other-year inputs then preserves inputs and the original household', () => {
    const original = MULTI_YEAR_HOUSEHOLD.toJSON();
    const code = householdCode(TEST_COUNTRIES.US, MULTI_YEAR_HOUSEHOLD);
    expect(code).toContain('"true-null-person"');
    expect(code).toContain('"false-household"');
    expect(code).toContain('"2023": 34');
    expect(code).toContain('"2023": "06037"');
    expect(code).not.toContain('"2024": None');
    expect(MULTI_YEAR_HOUSEHOLD.toJSON()).toEqual(original);
  });

  test('given household input with null values then cleans them up', () => {
    const code = householdCode(TEST_COUNTRIES.US, HOUSEHOLD_WITH_NULLS);
    expect(code).not.toContain('some_null_variable');
    expect(code).toContain('age');
    expect(code).toContain('employment_income');
  });

  test('given complex household then includes all people', () => {
    const code = householdCode(TEST_COUNTRIES.US, COMPLEX_HOUSEHOLD);
    expect(code).toContain('you');
    expect(code).toContain('your_partner');
    expect(code).toContain('child_1');
  });

  /**
   * Checks that brackets and parentheses are balanced in generated Python.
   * Counts (), {}, and [] pairs: any mismatch means invalid syntax.
   */
  function expectBalancedBrackets(code: string) {
    const depths = { '(': 0, '{': 0, '[': 0 };
    const opening = { ')': '(', '}': '{', ']': '[' } as const;
    for (const character of code) {
      if (character in depths) {
        depths[character as keyof typeof depths] += 1;
      } else if (character in opening) {
        const opener = opening[character as keyof typeof opening];
        depths[opener] -= 1;
        // A closing bracket never comes before its opening one.
        expect(depths[opener]).toBeGreaterThanOrEqual(0);
      }
    }
    expect(depths).toEqual({ '(': 0, '{': 0, '[': 0 });
  }

  test.each([false, true])(
    'given a reform policy and earning variation %s then generated code has balanced brackets',
    (earningVariation) => {
      expectBalancedBrackets(
        householdCode(
          TEST_COUNTRIES.US,
          SIMPLE_HOUSEHOLD,
          { policy: REFORM_ONLY_POLICY.reform.data },
          earningVariation
        )
      );
    }
  );

  test('given a saved string Infinity baseline policy then emits an imported unbounded value', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {
      role: 'baseline',
      policy: POLICY_WITH_STRING_INFINITY.baseline.data,
    });
    expect(code).toContain(EXPECTED_IMPORTS.NUMPY_IMPORT);
    expect(code).toContain('"2024-01-01.2100-12-31": np.inf');
  });

  test('given policy with Infinity then adds numpy import', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {
      policy: POLICY_WITH_INFINITY.reform.data,
    });
    expect(code).toContain(EXPECTED_IMPORTS.NUMPY_IMPORT);
    expect(code).toContain('"2024-01-01.2100-12-31": np.inf');
  });

  test('given policy with negative Infinity then adds numpy import', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {
      policy: POLICY_WITH_NEGATIVE_INFINITY.reform.data,
    });
    expect(code).toContain(EXPECTED_IMPORTS.NUMPY_IMPORT);
    expect(code).toContain('"2024-01-01.2100-12-31": -np.inf');
  });
});
