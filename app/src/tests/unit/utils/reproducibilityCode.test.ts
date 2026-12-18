import { describe, expect, test, vi } from 'vitest';
import { MICROCOSM_US_DEFAULT_DATASET_URI } from '@/constants';
import { TEST_COUNTRIES } from '@/tests/fixtures/constants';
import { DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS } from '@/tests/fixtures/pages/report-output/reproduce-in-python/reproducibilityMocks';
import {
  BASELINE_AND_REFORM_POLICY,
  COMPLEX_HOUSEHOLD,
  CTC_BASE_AMOUNT,
  CTC_PHASE_OUT_JOINT,
  ECONOMY_DATASETS,
  ECONOMY_RUN_VERSIONS,
  economyReproduction,
  EMPLOYER_PAYROLL_TAX_TERMS,
  EMPLOYER_PAYROLL_TAX_VERSIONS,
  EMPTY_POLICY,
  EXPECTED_COLAB_LINKS,
  EXPECTED_EMPLOYER_PAYROLL_TAX_ROWS,
  EXPECTED_EXTRA_VARIABLES_ARGUMENT,
  EXPECTED_IMPORTS,
  EXPECTED_STATE_REVENUE_ROWS,
  EXPECTED_UK_BUDGET_ROWS,
  EXPECTED_UK_EXTRA_VARIABLES,
  EXPECTED_US_NATIONWIDE_EMPLOYER_PAYROLL_TAX_CODE,
  EXPECTED_US_STATE_ECONOMY_CODE,
  HOUSEHOLD_TAX_TERM,
  HOUSEHOLD_WITH_NULLS,
  INCOME_ELASTICITY,
  MULTI_YEAR_HOUSEHOLD,
  PERSON_TAX_TERM,
  POLICY_WITH_INFINITY,
  POLICY_WITH_NEGATIVE_INFINITY,
  POLICY_WITH_STRING_INFINITY,
  REFORM_ONLY_POLICY,
  SECOND_TAX_ENTRY_VERSION,
  SIMPLE_HOUSEHOLD,
  storedParameterValue,
  SUBSTITUTION_ELASTICITY,
  TEST_DATASETS,
  TEST_REGIONS,
  TEST_YEARS,
  TWO_ENTRY_US_TAX_TABLE,
  UK_SIMPLE_HOUSEHOLD,
  ukEconomyReproduction,
  V2_POLICIES_BOTH_CUSTOM,
  V2_POLICIES_EMPTY,
  V2_POLICIES_WITH_REFORM,
} from '@/tests/fixtures/utils/reproducibilityCodeMocks';
import {
  convertPoliciesToV1Format,
  ECONOMY_REPRODUCTION_REASONS,
  getColabLink,
  getEconomyReproducibilityCode,
  getEconomyReproductionUnavailableReason,
  getHouseholdReproducibilityCode,
  getReproducibilityCodeBlock,
  getSideReformCode,
  reformDictFromV2Values,
  sanitizeStringToPython,
  usBudgetTaxVariables,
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

  describe('getReproducibilityCodeBlock', () => {
    describe('household simulations', () => {
      test('given SPM settings then reproduction preserves geography and emits Python None without rewriting strings', () => {
        const household = SIMPLE_HOUSEHOLD.withSPM({
          geography_kind: 'national',
          as_of: null,
          scenario: 'test_null_scenario',
        });
        const code = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          household,
          false
        ).join('\n');
        expect(code).toContain(
          'spm={"geography_kind": "national", "as_of": None, "scenario": "test_null_scenario"}'
        );
        expect(code).not.toContain('"as_of": null');
      });

      test('given US household with empty policy then generates basic simulation code', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          SIMPLE_HOUSEHOLD,
          false
        );
        const code = lines.join('\n');

        // Then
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
          getReproducibilityCodeBlock(
            'household',
            TEST_COUNTRIES.US,
            EMPTY_POLICY,
            TEST_REGIONS.US_NATIONAL,
            TEST_YEARS.DEFAULT,
            null,
            SIMPLE_HOUSEHOLD,
            false
          );

          expect(toPythonPackageSpy).toHaveBeenCalledOnce();
          expect(toV1CreationPayloadSpy).not.toHaveBeenCalled();
        } finally {
          toPythonPackageSpy.mockRestore();
          toV1CreationPayloadSpy.mockRestore();
        }
      });

      test('given UK household then uses policyengine_uk import', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.UK,
          EMPTY_POLICY,
          TEST_REGIONS.UK_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          UK_SIMPLE_HOUSEHOLD,
          false
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain(EXPECTED_IMPORTS.UK_HOUSEHOLD);
      });

      test('given household with reform policy then includes reform code', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          REFORM_ONLY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          SIMPLE_HOUSEHOLD,
          false
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain(EXPECTED_IMPORTS.REFORM_IMPORT);
        expect(code).toContain('reform = Reform.from_dict(');
        expect(code).toContain('reform=reform');
      });

      test('given policyengine version then adds pinned install line with country extra', () => {
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          null,
          false,
          true,
          '3.4.0'
        );
        const code = lines.join('\n');

        expect(code).toContain('%pip install "policyengine[us]==3.4.0"');
        expect(code).toContain(EXPECTED_IMPORTS.US_POLICY);
      });

      test('given UK policyengine version then installs UK extra before import', () => {
        const lines = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.UK,
          EMPTY_POLICY,
          TEST_REGIONS.UK_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          UK_SIMPLE_HOUSEHOLD,
          false,
          true,
          '3.4.0'
        );
        const code = lines.join('\n');

        expect(code).toContain('%pip install "policyengine[uk]==3.4.0"');
        expect(code).toContain(EXPECTED_IMPORTS.UK_HOUSEHOLD);
      });

      test('given household with earning variation then adds axes', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          SIMPLE_HOUSEHOLD,
          true // earningVariation enabled
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain('axes');
        expect(code).toContain('employment_income');
        expect(code).toContain('count');
        expect(code).toContain('401');
      });

      test('given null requested outputs and other-year inputs then preserves inputs and the original household', () => {
        const original = MULTI_YEAR_HOUSEHOLD.toJSON();
        const code = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          MULTI_YEAR_HOUSEHOLD
        ).join('\n');
        expect(code).toContain('"true-null-person"');
        expect(code).toContain('"false-household"');
        expect(code).toContain('"2023": 34');
        expect(code).toContain('"2023": "06037"');
        expect(code).not.toContain('"2024": None');
        expect(MULTI_YEAR_HOUSEHOLD.toJSON()).toEqual(original);
      });

      test('given household input with null values then cleans them up', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          HOUSEHOLD_WITH_NULLS,
          false
        );
        const code = lines.join('\n');

        // Then
        expect(code).not.toContain('some_null_variable');
        expect(code).toContain('age');
        expect(code).toContain('employment_income');
      });

      test('given complex household then includes all people', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          COMPLEX_HOUSEHOLD,
          false
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain('you');
        expect(code).toContain('your_partner');
        expect(code).toContain('child_1');
      });
    });

    describe('policy/microsimulations', () => {
      test('given US policy simulation then generates microsimulation code', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain(EXPECTED_IMPORTS.US_POLICY);
        expect(code).toContain('baseline = Microsimulation(');
        expect(code).toContain('reformed = Microsimulation(');
        expect(code).toContain('baseline_income = baseline.calculate(');
        expect(code).toContain('reformed_income = reformed.calculate(');
        expect(code).toContain('difference_income = reformed_income - baseline_income');
      });

      test('given UK policy simulation then uses policyengine_uk import', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.UK,
          EMPTY_POLICY,
          TEST_REGIONS.UK_NATIONAL,
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain(EXPECTED_IMPORTS.UK_POLICY);
      });

      test('given policy with reform then includes reform in microsimulation', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          REFORM_ONLY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain(EXPECTED_IMPORTS.REFORM_IMPORT);
        expect(code).toContain('reform = Reform.from_dict(');
        expect(code).toContain('reformed = Microsimulation(reform=reform');
      });

      test('given policy with baseline and reform then includes both', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          BASELINE_AND_REFORM_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain('baseline = Reform.from_dict(');
        expect(code).toContain('reform = Reform.from_dict(');
        expect(code).toContain('Microsimulation(reform=baseline');
        expect(code).toContain('Microsimulation(reform=reform');
      });

      test('given default US state region then uses Microcosm region scoping', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.CA_STATE, // "state/ca"
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain('import policyengine as pe');
        expect(code).toContain('from policyengine.core import Simulation');
        expect(code).toContain('datasets = pe.us.ensure_datasets');
        expect(code).toContain('region = pe.us.model.region_registry.get("state/ca")');
        expect(code).toContain('scoping_strategy=region.scoping_strategy');
        expect(code).not.toContain('states/CA.h5');
      });

      test('given default congressional district region then uses Microcosm region scoping', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.CA_DISTRICT, // "congressional_district/CA-01"
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain('import policyengine as pe');
        expect(code).toContain('from policyengine.core import Simulation');
        expect(code).toContain(
          'region = pe.us.model.region_registry.get("congressional_district/CA-01")'
        );
        expect(code).toContain('scoping_strategy=region.scoping_strategy');
        expect(code).not.toContain('districts/CA-01.h5');
      });

      test('given default US state region with reform then passes policy dict to scoped simulation', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          REFORM_ONLY_POLICY,
          TEST_REGIONS.CA_STATE,
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain('reform_policy = {');
        expect(code).toContain('policy=reform_policy');
        expect(code).not.toContain('from policyengine_core.reforms import Reform');
        expect(code).not.toContain('reform = Reform.from_dict(');
      });

      test('given resolved Microcosm default dataset for state region then still uses region scoping', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.CA_STATE,
          TEST_YEARS.DEFAULT,
          'hf://policyengine/populace-us/populace_us_2024.h5@populace-us-2024-sparse-l0-refit',
          null,
          false,
          false
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain('region = pe.us.model.region_registry.get("state/ca")');
        expect(code).toContain('scoping_strategy=region.scoping_strategy');
        expect(code).not.toContain('dataset="hf://policyengine/populace-us');
      });

      test('given pinned state dataset url then uses it verbatim instead of floating state path', () => {
        const datasetUrl = 'hf://policyengine/policyengine-us-data/states/CA.h5@1.77.0';
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.CA_STATE,
          TEST_YEARS.DEFAULT,
          datasetUrl,
          null,
          false,
          false
        );
        const code = lines.join('\n');

        expect(code).toContain(`dataset="${datasetUrl}"`);
      });

      test('given place region then uses state dataset with place_fips filtering', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.NJ_PLACE, // "place/NJ-57000"
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then - uses parent state's dataset, not a city-specific one
        expect(code).toContain('states/NJ.h5');
        expect(code).not.toContain('cities/');
        // Filters by place_fips
        expect(code).toContain('place_fips');
        expect(code).toContain('57000');
        // Creates filtered dataframe for simulations
        expect(code).toContain('subset_df');
        expect(code).toContain('Microsimulation(dataset=subset_df');
        // Includes pandas import for filtering
        expect(code).toContain('import pandas as pd');
      });

      test('given pinned place dataset url then uses it verbatim for filtering', () => {
        const datasetUrl = 'hf://policyengine/policyengine-us-data/states/NJ.h5@1.77.0';
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.NJ_PLACE,
          TEST_YEARS.DEFAULT,
          datasetUrl,
          null,
          false,
          false
        );
        const code = lines.join('\n');

        expect(code).toContain(`Microsimulation(dataset="${datasetUrl}")`);
      });

      test('given non-default dataset then includes dataset URL', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          TEST_DATASETS.ENHANCED_CPS,
          null,
          false,
          false // not the default dataset
        );
        const code = lines.join('\n');

        // Then - a bare US national dataset name resolves to the certified
        // populace-us URI, never the deprecated policyengine-us-data repo.
        expect(code).toContain(`dataset="${MICROCOSM_US_DEFAULT_DATASET_URI}"`);
        expect(code).not.toContain('policyengine-us-data');
      });

      test('given full dataset url then uses it verbatim', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          'hf://policyengine/policyengine-us-data/enhanced_cps_2024.h5@1.77.0',
          null,
          false,
          false
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain(
          'dataset="hf://policyengine/policyengine-us-data/enhanced_cps_2024.h5@1.77.0"'
        );
      });

      test('given UK private dataset url then rewrites it to the public repo for reproduction', () => {
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.UK,
          EMPTY_POLICY,
          TEST_REGIONS.UK_NATIONAL,
          TEST_YEARS.DEFAULT,
          TEST_DATASETS.ENHANCED_FRS_PRIVATE_URL,
          null,
          false,
          false
        );
        const code = lines.join('\n');

        expect(code).toContain(
          'dataset="hf://policyengine/policyengine-uk-data/enhanced_frs_2023_24.h5@1.40.3"'
        );
        expect(code).not.toContain('policyengine-uk-data-private');
      });

      test('given default dataset then omits dataset specifier', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          TEST_DATASETS.CPS,
          null,
          false,
          true // is the default dataset
        );
        const code = lines.join('\n');

        // Then
        expect(code).not.toContain('dataset=');
      });

      test('given null dataset then does not include dataset specifier', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).not.toContain('dataset=');
      });

      test('given specific year then uses that year in calculation', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          EMPTY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.PREVIOUS,
          null
        );
        const code = lines.join('\n');

        // Then
        expect(code).toContain(`period=${TEST_YEARS.PREVIOUS}`);
      });
    });

    describe('syntax validation', () => {
      /**
       * Checks that brackets and parentheses are balanced in generated Python.
       * Counts (), {}, and [] pairs — any mismatch means invalid syntax.
       */
      function assertBalancedBrackets(code: string) {
        let parens = 0;
        let braces = 0;
        let squares = 0;
        for (const ch of code) {
          if (ch === '(') {
            parens++;
          }
          if (ch === ')') {
            parens--;
          }
          if (ch === '{') {
            braces++;
          }
          if (ch === '}') {
            braces--;
          }
          if (ch === '[') {
            squares++;
          }
          if (ch === ']') {
            squares--;
          }
          // Should never go negative (closing before opening)
          expect(parens).toBeGreaterThanOrEqual(0);
          expect(braces).toBeGreaterThanOrEqual(0);
          expect(squares).toBeGreaterThanOrEqual(0);
        }
        expect(parens).toBe(0);
        expect(braces).toBe(0);
        expect(squares).toBe(0);
      }

      test('given reform-only policy then generated code has balanced brackets', () => {
        // When
        const code = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          REFORM_ONLY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          SIMPLE_HOUSEHOLD,
          false
        ).join('\n');

        // Then
        assertBalancedBrackets(code);
      });

      test('given baseline-and-reform policy then generated code has balanced brackets', () => {
        // When
        const code = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          BASELINE_AND_REFORM_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null
        ).join('\n');

        // Then
        assertBalancedBrackets(code);
      });

      test('given household with earning variation then generated code has balanced brackets', () => {
        // When
        const code = getReproducibilityCodeBlock(
          'household',
          TEST_COUNTRIES.US,
          REFORM_ONLY_POLICY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null,
          SIMPLE_HOUSEHOLD,
          true
        ).join('\n');

        // Then
        assertBalancedBrackets(code);
      });

      test('given place region with reform then generated code has balanced brackets', () => {
        // When
        const code = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          REFORM_ONLY_POLICY,
          TEST_REGIONS.NJ_PLACE,
          TEST_YEARS.DEFAULT,
          null
        ).join('\n');

        // Then
        assertBalancedBrackets(code);
      });
    });

    describe('infinity handling', () => {
      test('given a saved string Infinity baseline policy then emits an imported unbounded value', () => {
        const code = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          POLICY_WITH_STRING_INFINITY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT
        ).join('\n');
        expect(code).toContain('import numpy as np');
        expect(code).toContain('"2024-01-01.2100-12-31": np.inf');
      });
      test('given policy with Infinity then adds numpy import', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          POLICY_WITH_INFINITY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then - the unbounded policy value survives JSON serialization.
        expect(code).toContain(EXPECTED_IMPORTS.NUMPY_IMPORT);
        expect(code).toContain('"2024-01-01.2100-12-31": np.inf');
      });

      test('given policy with negative Infinity then adds numpy import', () => {
        // When
        const lines = getReproducibilityCodeBlock(
          'policy',
          TEST_COUNTRIES.US,
          POLICY_WITH_NEGATIVE_INFINITY,
          TEST_REGIONS.US_NATIONAL,
          TEST_YEARS.DEFAULT,
          null
        );
        const code = lines.join('\n');

        // Then - numpy import is added because the code detects -Infinity values
        expect(code).toContain(EXPECTED_IMPORTS.NUMPY_IMPORT);
        expect(code).toContain('"2024-01-01.2100-12-31": -np.inf');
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

describe("reformDictFromV2Values (the simulation service's periods)", () => {
  test('given one value with no end date then it runs to the end of 2200', () => {
    // When
    const reform = reformDictFromV2Values([
      storedParameterValue(CTC_BASE_AMOUNT, 3000, '2026-01-01T00:00:00Z'),
    ]);

    // Then
    expect(reform).toEqual({ [CTC_BASE_AMOUNT]: { '2026-01-01.2200-12-31': 3000 } });
  });

  test('given an open value followed by a later one then the first stops the day before the second starts', () => {
    // Given: listed out of order
    const values = [
      storedParameterValue(CTC_BASE_AMOUNT, 3500, '2028-01-01T00:00:00Z'),
      storedParameterValue(CTC_BASE_AMOUNT, 3000, '2026-01-01T00:00:00Z'),
    ];

    // When
    const reform = reformDictFromV2Values(values);

    // Then
    expect(reform).toEqual({
      [CTC_BASE_AMOUNT]: { '2026-01-01.2027-12-31': 3000, '2028-01-01.2200-12-31': 3500 },
    });
  });

  test('given a value with an end date then it runs to that date', () => {
    // When
    const reform = reformDictFromV2Values([
      storedParameterValue(CTC_BASE_AMOUNT, 3000, '2026-01-01T00:00:00Z', '2027-12-31T00:00:00Z'),
      storedParameterValue(CTC_BASE_AMOUNT, 2800, '2027-06-01T00:00:00Z'),
    ]);

    // Then: an end date is kept even when a later value starts before it
    expect(reform).toEqual({
      [CTC_BASE_AMOUNT]: { '2026-01-01.2027-12-31': 3000, '2027-06-01.2200-12-31': 2800 },
    });
  });

  test('given two values starting the same day then the earlier one is left out', () => {
    // When
    const reform = reformDictFromV2Values([
      storedParameterValue(CTC_BASE_AMOUNT, 3000, '2026-01-01T00:00:00Z'),
      storedParameterValue(CTC_BASE_AMOUNT, 3200, '2026-01-01T12:00:00Z'),
    ]);

    // Then: the first would end the day before it starts
    expect(reform).toEqual({ [CTC_BASE_AMOUNT]: { '2026-01-01.2200-12-31': 3200 } });
  });

  test('given a start date with a time zone offset then its UTC day starts the period', () => {
    // When
    const reform = reformDictFromV2Values([
      storedParameterValue(CTC_BASE_AMOUNT, 3000, '2026-01-01T03:00:00+05:00'),
    ]);

    // Then
    expect(reform).toEqual({ [CTC_BASE_AMOUNT]: { '2025-12-31.2200-12-31': 3000 } });
  });

  test('given a value starting after 2200 then it is left out, and values of other parameters keep their own periods', () => {
    // When
    const reform = reformDictFromV2Values([
      storedParameterValue(INCOME_ELASTICITY, -0.05, '2026-01-01T00:00:00Z'),
      storedParameterValue(CTC_BASE_AMOUNT, 3000, '2201-01-01T00:00:00Z'),
      storedParameterValue(CTC_BASE_AMOUNT, 3000, '2026-01-01T00:00:00'),
    ]);

    // Then
    expect(reform).toEqual({
      [CTC_BASE_AMOUNT]: { '2026-01-01.2200-12-31': 3000 },
      [INCOME_ELASTICITY]: { '2026-01-01.2200-12-31': -0.05 },
    });
  });
});

describe('getSideReformCode', () => {
  test('given a side with no policy and no dynamic then both rows are empty dictionaries', () => {
    expect(getSideReformCode('baseline', {}, {})).toEqual([
      'baseline_policy = {}',
      'baseline_dynamic = {}',
    ]);
  });
});

describe('usBudgetTaxVariables', () => {
  test("given a run before the second entry's version then it gets the first entry's variables", () => {
    expect(usBudgetTaxVariables('6.29.9', TWO_ENTRY_US_TAX_TABLE)).toEqual([HOUSEHOLD_TAX_TERM]);
  });

  test("given a run on the second entry's version then it gets the second entry's variables", () => {
    expect(usBudgetTaxVariables(SECOND_TAX_ENTRY_VERSION, TWO_ENTRY_US_TAX_TABLE)).toEqual([
      HOUSEHOLD_TAX_TERM,
      PERSON_TAX_TERM,
    ]);
  });

  test("given a run after the second entry's version, compared as numbers, then it gets the second entry's variables", () => {
    expect(usBudgetTaxVariables('6.100.0', TWO_ENTRY_US_TAX_TABLE)).toEqual([
      HOUSEHOLD_TAX_TERM,
      PERSON_TAX_TERM,
    ]);
  });

  test('given a run before the employer taxes count then it totals household_tax', () => {
    expect(usBudgetTaxVariables(ECONOMY_RUN_VERSIONS.POLICYENGINE)).toEqual([HOUSEHOLD_TAX_TERM]);
  });

  test('given a run on the release that counts federal employer payroll tax then it gets household_tax and the three employer taxes', () => {
    expect(usBudgetTaxVariables(EMPLOYER_PAYROLL_TAX_VERSIONS.RELEASE)).toEqual(
      EMPLOYER_PAYROLL_TAX_TERMS
    );
  });

  test('given a run on a later patch release then it gets household_tax and the three employer taxes', () => {
    expect(usBudgetTaxVariables(EMPLOYER_PAYROLL_TAX_VERSIONS.LATER_PATCH)).toEqual(
      EMPLOYER_PAYROLL_TAX_TERMS
    );
  });

  test("given a run on API v1's version then it gets household_tax alone", () => {
    expect(usBudgetTaxVariables(EMPLOYER_PAYROLL_TAX_VERSIONS.API_V1)).toEqual([
      HOUSEHOLD_TAX_TERM,
    ]);
  });

  test('given a run on the release just before then it gets household_tax alone', () => {
    expect(usBudgetTaxVariables(EMPLOYER_PAYROLL_TAX_VERSIONS.BEFORE_RELEASE)).toEqual([
      HOUSEHOLD_TAX_TERM,
    ]);
  });
});

describe('getEconomyReproducibilityCode', () => {
  test("given a US state report whose reform has a policy and a dynamic then the code is the design's example", () => {
    expect(getEconomyReproducibilityCode(economyReproduction())).toEqual(
      EXPECTED_US_STATE_ECONOMY_CODE
    );
  });

  test('given a US national report then the code has no region and no scoping strategy', () => {
    // When
    const code = getEconomyReproducibilityCode(economyReproduction({ regionCode: 'us' }));

    // Then
    expect(code).toEqual(
      EXPECTED_US_STATE_ECONOMY_CODE.filter(
        (line, index, lines) =>
          !line.includes('region') && !(line === '' && lines[index + 1]?.startsWith('region'))
      )
    );
  });

  test("given a UK report then it totals the government's tax and spending with the extra variables", () => {
    // When
    const code = getEconomyReproducibilityCode(ukEconomyReproduction());

    // Then
    expect(code[1]).toBe(
      `%pip install "policyengine[uk]==${ECONOMY_RUN_VERSIONS.POLICYENGINE}" "policyengine-uk==${ECONOMY_RUN_VERSIONS.UK_PACKAGE}"`
    );
    expect(code.filter((row) => /^(import|from) /.test(row))).toEqual([
      'import policyengine as pe',
      'from policyengine.outputs import ChangeAggregate, ChangeAggregateType',
    ]);
    const extraVariablesStart = code.indexOf(EXPECTED_UK_EXTRA_VARIABLES[0]);
    expect(
      code.slice(extraVariablesStart, extraVariablesStart + EXPECTED_UK_EXTRA_VARIABLES.length)
    ).toEqual(EXPECTED_UK_EXTRA_VARIABLES);
    expect(code.filter((row) => row === EXPECTED_EXTRA_VARIABLES_ARGUMENT)).toHaveLength(2);
    expect(code).toContain(
      `    datasets = pe.uk.ensure_datasets(years=[year], datasets=["${ECONOMY_DATASETS.UK}"])`
    );
    expect(code).toContain('        tax_benefit_model_version=pe.uk.model,');
    expect(code).not.toContain('        scoping_strategy=region.scoping_strategy,');
    const budgetStart = code.indexOf(EXPECTED_UK_BUDGET_ROWS[0]);
    expect(code.slice(budgetStart, budgetStart + EXPECTED_UK_BUDGET_ROWS.length)).toEqual(
      EXPECTED_UK_BUDGET_ROWS
    );
  });

  test("given a budget window then one loop calculates every year and the window's total follows", () => {
    // When
    const code = getEconomyReproducibilityCode(economyReproduction({ years: [2026, 2027, 2028] }));

    // Then
    expect(code).toContain('for year in [2026, 2027, 2028]:');
    expect(code.slice(-5)).toEqual([
      '    benefit_spending_change = change(baseline, reformed, "household_benefits")',
      '    budgetary_impact = tax_revenue_change - benefit_spending_change',
      '    total_budgetary_impact += budgetary_impact',
      '    print(year, "budgetary impact:", round(budgetary_impact))',
      'print("Total budgetary impact:", round(total_budgetary_impact))',
    ]);
    expect(code[code.indexOf('for year in [2026, 2027, 2028]:') - 1]).toBe(
      'total_budgetary_impact = 0'
    );
  });

  test('given sides with different policies and dynamics then each side sets its own', () => {
    // Given
    const baselinePolicy = { [CTC_PHASE_OUT_JOINT]: { '2026-01-01.2200-12-31': 500000 } };
    const baselineDynamic = { [SUBSTITUTION_ELASTICITY]: { '2026-01-01.2200-12-31': 0.25 } };

    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({ baseline: { policy: baselinePolicy, dynamic: baselineDynamic } })
    );

    // Then
    const sides = code.slice(
      code.indexOf('baseline_policy = {'),
      code.indexOf('reform_dynamic = {')
    );
    expect(sides).toEqual([
      'baseline_policy = {',
      `  "${CTC_PHASE_OUT_JOINT}": {`,
      '    "2026-01-01.2200-12-31": 500000',
      '  }',
      '}',
      'baseline_dynamic = {',
      `  "${SUBSTITUTION_ELASTICITY}": {`,
      '    "2026-01-01.2200-12-31": 0.25',
      '  }',
      '}',
      '',
      'reform_policy = {',
      `  "${CTC_BASE_AMOUNT}": {`,
      '    "2026-01-01.2200-12-31": 3000',
      '  }',
      '}',
    ]);
    expect(code).toContain('        policy={**baseline_policy, **baseline_dynamic},');
    expect(code).toContain('        policy={**reform_policy, **reform_dynamic},');
  });

  test('given an infinite value then numpy is imported and the value is np.inf', () => {
    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({
        baseline: {
          policy: { [CTC_PHASE_OUT_JOINT]: { '2026-01-01.2200-12-31': 'Infinity' } },
          dynamic: {},
        },
      })
    );

    // Then
    expect(code).toContain('import numpy as np');
    expect(code).toContain('    "2026-01-01.2200-12-31": np.inf');
  });

  test('given a report whose overview leads with state revenue then each year prints the state revenue change too', () => {
    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({ regionCode: 'state/ut', stateRevenue: true })
    );

    // Then
    expect(code).toContain('from policyengine.outputs import ChangeAggregate, ChangeAggregateType');
    expect(code.slice(-EXPECTED_STATE_REVENUE_ROWS.length)).toEqual(EXPECTED_STATE_REVENUE_ROWS);
  });

  test('given a budget window whose overview leads with state revenue then the state revenue total follows too', () => {
    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({ regionCode: 'state/ut', stateRevenue: true, years: [2026, 2027] })
    );

    // Then
    expect(code).toContain('total_state_revenue_change = 0');
    expect(code).toContain('    total_state_revenue_change += state_revenue_change');
    expect(code.slice(-2)).toEqual([
      'print("Total budgetary impact:", round(total_budgetary_impact))',
      'print("Total state revenue change:", round(total_state_revenue_change))',
    ]);
  });

  test('given a US run that gets a household term and a person term then the code adds a row for each and asks .py for the person one', () => {
    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({ policyengineVersion: SECOND_TAX_ENTRY_VERSION }),
      TWO_ENTRY_US_TAX_TABLE
    );

    // Then
    const taxStart = code.indexOf('    tax_revenue_change = (');
    expect(code.slice(taxStart, taxStart + 4)).toEqual([
      '    tax_revenue_change = (',
      `        change(baseline, reformed, "${HOUSEHOLD_TAX_TERM.variable}")`,
      `        + change(baseline, reformed, "${PERSON_TAX_TERM.variable}")`,
      '    )',
    ]);
    const extraVariablesStart = code.indexOf('extra_variables = {');
    expect(code.slice(extraVariablesStart, extraVariablesStart + 5)).toEqual([
      'extra_variables = {',
      '  "person": [',
      `    "${PERSON_TAX_TERM.variable}"`,
      '  ]',
      '}',
    ]);
  });

  test('given a US nationwide run on the release that counts federal employer payroll tax then the code asks for the person outputs and totals the employer taxes', () => {
    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({
        regionCode: 'us',
        policyengineVersion: EMPLOYER_PAYROLL_TAX_VERSIONS.RELEASE,
      })
    );

    // Then
    expect(code).toEqual(EXPECTED_US_NATIONWIDE_EMPLOYER_PAYROLL_TAX_CODE);
  });

  test("given a US budget window on that release then each year's simulations calculate the person outputs", () => {
    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({
        regionCode: 'us',
        policyengineVersion: EMPLOYER_PAYROLL_TAX_VERSIONS.RELEASE,
        years: [2026, 2027, 2028],
      })
    );

    // Then
    expect(code.filter((row) => row === EXPECTED_EXTRA_VARIABLES_ARGUMENT)).toHaveLength(2);
    const budgetStart = code.indexOf(EXPECTED_EMPLOYER_PAYROLL_TAX_ROWS[0]);
    expect(code.slice(budgetStart - 3, budgetStart)).toEqual([
      '        policy={**reform_policy, **reform_dynamic},',
      EXPECTED_EXTRA_VARIABLES_ARGUMENT,
      '    )',
    ]);
    expect(code.slice(budgetStart)).toEqual([
      ...EXPECTED_EMPLOYER_PAYROLL_TAX_ROWS,
      '    budgetary_impact = tax_revenue_change - benefit_spending_change',
      '    total_budgetary_impact += budgetary_impact',
      '    print(year, "budgetary impact:", round(budgetary_impact))',
      'print("Total budgetary impact:", round(total_budgetary_impact))',
    ]);
  });

  test('given a US run on the release just before then its code totals household_tax alone and asks .py for no extra variables', () => {
    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({ policyengineVersion: EMPLOYER_PAYROLL_TAX_VERSIONS.BEFORE_RELEASE })
    );

    // Then
    expect(code).toEqual(
      EXPECTED_US_STATE_ECONOMY_CODE.map((row) =>
        row.replace(
          `policyengine[us]==${ECONOMY_RUN_VERSIONS.POLICYENGINE}`,
          `policyengine[us]==${EMPLOYER_PAYROLL_TAX_VERSIONS.BEFORE_RELEASE}`
        )
      )
    );
  });
});

describe('getEconomyReproductionUnavailableReason', () => {
  test('given a run that records no package versions then it gives the reason, and no code', () => {
    // Given
    const reproduction = economyReproduction({ policyengineVersion: null });

    // Then
    expect(getEconomyReproductionUnavailableReason(reproduction)).toBe(
      ECONOMY_REPRODUCTION_REASONS.NO_VERSIONS
    );
    expect(getEconomyReproducibilityCode(reproduction)).toEqual([]);
  });

  test('given a side whose policy or dynamic has not loaded then it gives the reason', () => {
    expect(getEconomyReproductionUnavailableReason(economyReproduction({ reform: null }))).toBe(
      ECONOMY_REPRODUCTION_REASONS.NOT_LOADED
    );
  });

  test('given a report with an SPM selection then it gives the reason', () => {
    expect(
      getEconomyReproductionUnavailableReason(
        economyReproduction({ options: { spm: { scenario: 'baseline' } } })
      )
    ).toBe(ECONOMY_REPRODUCTION_REASONS.SPM);
  });

  test('given a report that names no dataset then it gives the reason', () => {
    expect(
      getEconomyReproductionUnavailableReason(economyReproduction({ datasetName: null }))
    ).toBe(ECONOMY_REPRODUCTION_REASONS.NO_DATASET);
  });

  test('given a UK run on .py 6.20.4 then it gives the reason, and on 6.20.5 the code', () => {
    // Given
    const earlier = ukEconomyReproduction({
      policyengineVersion: ECONOMY_RUN_VERSIONS.UK_EARLIER_BUDGET,
    });
    const current = ukEconomyReproduction({
      policyengineVersion: ECONOMY_RUN_VERSIONS.UK_CURRENT_BUDGET,
    });

    // Then
    expect(getEconomyReproductionUnavailableReason(earlier)).toBe(
      ECONOMY_REPRODUCTION_REASONS.UK_EARLIER_BUDGET
    );
    expect(getEconomyReproductionUnavailableReason(current)).toBeNull();
    expect(getEconomyReproducibilityCode(current).length).toBeGreaterThan(0);
  });

  test('given a UK run whose .py version is not three numbers then it gives the UK reason', () => {
    expect(
      getEconomyReproductionUnavailableReason(
        ukEconomyReproduction({ policyengineVersion: ECONOMY_RUN_VERSIONS.UNREADABLE })
      )
    ).toBe(ECONOMY_REPRODUCTION_REASONS.UK_EARLIER_BUDGET);
  });

  test('given a US run whose .py version is not three numbers then it gives the US reason', () => {
    expect(
      getEconomyReproductionUnavailableReason(
        economyReproduction({ policyengineVersion: ECONOMY_RUN_VERSIONS.UNREADABLE })
      )
    ).toBe(ECONOMY_REPRODUCTION_REASONS.US_UNREADABLE_VERSION);
  });
});
