import { describe, expect, test, vi } from 'vitest';
import type { Household } from '@/models/Household';
import { DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS } from '@/tests/fixtures/components/flagship/report/household/reproducibilityMocks';
import { TEST_COUNTRIES } from '@/tests/fixtures/constants';
import { CPI_INDEXING } from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import {
  householdWithSeparateClaimant,
  ROLE_TEST_YEAR,
} from '@/tests/fixtures/models/builderClaimantRolesMocks';
import { SPM_RECEIPT } from '@/tests/fixtures/spm/spmMocks';
import {
  COMPLEX_HOUSEHOLD,
  COMPLEX_HOUSEHOLD_STORED_ORDER,
  CTC_BASE_AMOUNT,
  CTC_PHASE_OUT_JOINT,
  CTC_REFORM_POLICY,
  ECONOMY_DATASETS,
  ECONOMY_RUN_VERSIONS,
  economyReproduction,
  EMPLOYER_PAYROLL_TAX_TERMS,
  EMPLOYER_PAYROLL_TAX_VERSIONS,
  EXPECTED_COLAB_LINKS,
  EXPECTED_EMPLOYER_PAYROLL_TAX_ROWS,
  EXPECTED_EXTRA_VARIABLES_ARGUMENT,
  EXPECTED_HOUSEHOLD_CODE_WITH_DYNAMIC,
  EXPECTED_IMPORTS,
  EXPECTED_STATE_REVENUE_ROWS,
  EXPECTED_UK_BUDGET_ROWS,
  EXPECTED_UK_EXTRA_VARIABLES,
  EXPECTED_US_NATIONWIDE_EMPLOYER_PAYROLL_TAX_CODE,
  EXPECTED_US_STATE_ECONOMY_CODE,
  HOUSEHOLD_RUN_VERSIONS,
  HOUSEHOLD_TAX_TERM,
  HOUSEHOLD_WITH_EMPTY_GROUPS,
  HOUSEHOLD_WITH_NULLS,
  HOUSEHOLD_WITH_REMOVED_INPUT,
  INCOME_ELASTICITY,
  INCOME_ELASTICITY_DYNAMIC,
  INFINITE_DYNAMIC,
  MULTI_YEAR_HOUSEHOLD,
  PE_IMPORT,
  PERSON_TAX_TERM,
  POLICY_WITH_INFINITY,
  POLICY_WITH_NEGATIVE_INFINITY,
  POLICY_WITH_STRING_INFINITY,
  REFORM_ONLY_POLICY,
  SECOND_TAX_ENTRY_VERSION,
  SIMPLE_HOUSEHOLD,
  storedParameterValue,
  SUBSTITUTION_ELASTICITY,
  TEST_YEARS,
  TWO_ENTRY_US_TAX_TABLE,
  UK_SIMPLE_HOUSEHOLD,
  ukEconomyReproduction,
} from '@/tests/fixtures/utils/reproducibilityCodeMocks';
import {
  ECONOMY_REPRODUCTION_REASONS,
  getColabLink,
  getEconomyReproducibilityCode,
  getEconomyReproductionUnavailableReason,
  getHouseholdReproducibilityCode,
  getHouseholdReproductionUnavailableReason,
  getSideReformCode,
  HOUSEHOLD_REPRODUCTION_REASONS,
  householdCalculationArguments,
  reformDictFromV2Values,
  sanitizeStringToPython,
  usBudgetTaxVariables,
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
    expect(code).toContain('"value": [result.household[variable] for variable in variables],');
    expect(code.trimEnd().endsWith('print(df)')).toBe(true);
  });

  test("given an earnings variation then the DataFrame has one row per earnings level, with the people's earnings added up", () => {
    const code = getHouseholdReproducibilityCode(TEST_COUNTRIES.US, reproduction, year, {
      earningVariation: true,
      includeDataFrame: true,
    }).join('\n');

    expect(code).toContain('    axes=[[{"name": "employment_income", "period": "2024", "min": 0,');
    expect(code).toContain(
      'employment_income = [sum(levels) for levels in zip(*(person["employment_income"] for person in result.person))]'
    );
    expect(code).toContain('        "employment_income": employment_income,');
    expect(code).toContain(
      '        "household_net_income": result.household["household_net_income"],'
    );
  });

  test('given a recorded release then its comment leaves out the data, which a household does not use', () => {
    const code = getHouseholdReproducibilityCode(
      TEST_COUNTRIES.US,
      { ...reproduction, policyengineBundle: { data_version: '2024.1.0', bundle_id: 'b3' } },
      year
    );

    expect(code).toContain('# Recorded release: Bundle b3');
    expect(code.join('\n')).not.toContain('2024.1.0');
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
      {
        role: 'reform',
        household,
        policy: {},
        policyengineVersion: HOUSEHOLD_RUN_VERSIONS.POLICYENGINE,
        modelVersion: HOUSEHOLD_RUN_VERSIONS.US_PACKAGE,
        ...reproduction,
      },
      TEST_YEARS.DEFAULT,
      { earningVariation }
    ).join('\n');
  }

  test("given a side with a policy and a dynamic then the block calculates the household with .py, with the side's values as one reform", () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {
      policy: CTC_REFORM_POLICY,
      dynamic: INCOME_ELASTICITY_DYNAMIC,
    });

    expect(code.split('\n')).toEqual(EXPECTED_HOUSEHOLD_CODE_WITH_DYNAMIC);
  });

  test('given a side with only a dynamic then its policy is an empty dictionary and the dynamic is the reform', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {
      dynamic: INCOME_ELASTICITY_DYNAMIC,
    });

    expect(code).toContain('reform_policy = {}\nreform_dynamic = {\n');
    expect(code).toContain(`"${INCOME_ELASTICITY}"`);
    expect(code).toContain('    reform={**reform_policy, **reform_dynamic},');
  });

  test('given a side with no policy and no dynamic then the code sets neither and passes no reform', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD);

    expect(code).not.toContain('reform=');
    expect(code).not.toContain('_policy');
    expect(code).not.toContain('_dynamic');
    expect(code).not.toContain(EXPECTED_IMPORTS.REFORM_IMPORT);
  });

  test('given a dynamic with an infinite value then numpy is imported and the value is np.inf', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {
      dynamic: INFINITE_DYNAMIC,
    });

    expect(code).toContain(EXPECTED_IMPORTS.NUMPY_IMPORT);
    expect(code).toContain('"2026-01-01.2200-12-31": np.inf');
  });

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
      `    spm={"geography_kind": "national", "forecast_content_sha256": "${SPM_RECEIPT.forecast_sha256}", "scenario": "test_null_scenario", "as_of": None},`
    );
    expect(code).not.toContain('"as_of": null');
    // The SPM unit's results, and the settings and receipt .py used.
    expect(code).toContain('print(result.spm_unit)');
    expect(code).toContain('print(result.provenance)');
  });

  test('given US household with empty policy then the block calls .py and prints the net income', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD);
    expect(code).toContain(PE_IMPORT);
    expect(code).toContain('result = pe.us.calculate_household(');
    expect(code).toContain('    year=2024,');
    expect(code).toContain('print(result.household.household_net_income)');
    expect(code).not.toContain(EXPECTED_IMPORTS.US_HOUSEHOLD);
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

  test("given UK household then the block calls .py's UK household calculation", () => {
    const code = householdCode(TEST_COUNTRIES.UK, UK_SIMPLE_HOUSEHOLD);
    expect(code).toContain('result = pe.uk.calculate_household(');
    expect(code).not.toContain(EXPECTED_IMPORTS.UK_HOUSEHOLD);
  });

  test('given household with reform policy then sets it as the reform', () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {
      policy: REFORM_ONLY_POLICY.reform.data,
    });
    expect(code).toContain('reform_policy = {\n  "gov.irs.credits.ctc.amount.base": {');
    expect(code).toContain('reform_dynamic = {}');
    expect(code).toContain('    reform={**reform_policy, **reform_dynamic},');
    expect(code).not.toContain(EXPECTED_IMPORTS.REFORM_IMPORT);
  });

  test('given UK policyengine version then installs UK extra before import', () => {
    const code = householdCode(TEST_COUNTRIES.UK, UK_SIMPLE_HOUSEHOLD, {
      modelVersion: HOUSEHOLD_RUN_VERSIONS.UK_PACKAGE,
    });
    expect(code).toContain(
      `%pip install "policyengine[uk]==${HOUSEHOLD_RUN_VERSIONS.POLICYENGINE}" "policyengine-uk==${HOUSEHOLD_RUN_VERSIONS.UK_PACKAGE}"`
    );
    expect(code.indexOf(`policyengine[uk]==${HOUSEHOLD_RUN_VERSIONS.POLICYENGINE}`)).toBeLessThan(
      code.indexOf(PE_IMPORT)
    );
  });

  test('given the order its calculation took the people in then the code lists them in it, and each group names them by their place in it', () => {
    const code = householdCode(TEST_COUNTRIES.US, COMPLEX_HOUSEHOLD, {
      personOrder: COMPLEX_HOUSEHOLD_STORED_ORDER,
    });

    const childRow = code.indexOf('        {  # child_1');
    const youRow = code.indexOf('        {  # you');
    const partnerRow = code.indexOf('        {  # your_partner');
    expect(childRow).toBeGreaterThan(-1);
    expect(childRow).toBeLessThan(youRow);
    expect(youRow).toBeLessThan(partnerRow);
    expect(code).toContain('            "members": [1, 2],');
    expect(code).toContain('            "members": [0],');
  });

  test('given that order with "you" second and an earning variation then the axis varies "you" by their place', () => {
    const code = householdCode(
      TEST_COUNTRIES.US,
      COMPLEX_HOUSEHOLD,
      { personOrder: COMPLEX_HOUSEHOLD_STORED_ORDER },
      true
    );

    expect(code).toContain(
      '    axes=[[{"name": "employment_income", "period": "2024", "min": 0, "max": 200000, "count": 401, "index": 1}]],'
    );
    expect(code).not.toContain('"employment_income": 55000');
    expect(code).toContain('"employment_income": 45000');
  });

  test("given household with earning variation then varies the first adult's earnings with axes, in place of their own", () => {
    const code = householdCode(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, {}, true);
    expect(code).toContain(
      '    axes=[[{"name": "employment_income", "period": "2024", "min": 0, "max": 200000, "count": 401}]],'
    );
    expect(code).not.toContain('"employment_income": 55000');
  });

  test('given inputs for another year then there is no code, its reason, and the household is unchanged', () => {
    const original = MULTI_YEAR_HOUSEHOLD.toJSON();
    const reproduction: HouseholdReproduction = {
      role: 'reform',
      household: MULTI_YEAR_HOUSEHOLD,
      policy: {},
      policyengineVersion: HOUSEHOLD_RUN_VERSIONS.POLICYENGINE,
      modelVersion: HOUSEHOLD_RUN_VERSIONS.US_PACKAGE,
    };

    expect(householdCode(TEST_COUNTRIES.US, MULTI_YEAR_HOUSEHOLD)).toBe('');
    expect(
      getHouseholdReproductionUnavailableReason(TEST_COUNTRIES.US, reproduction, TEST_YEARS.DEFAULT)
    ).toBe(HOUSEHOLD_REPRODUCTION_REASONS.OTHER_PERIOD(TEST_YEARS.DEFAULT));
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

describe("householdCalculationArguments (.py's calculate_household)", () => {
  function argumentsOf(
    countryId: string,
    household: Household,
    policyengineVersion: string | null = HOUSEHOLD_RUN_VERSIONS.POLICYENGINE,
    year: number = TEST_YEARS.DEFAULT
  ) {
    return householdCalculationArguments({
      countryId,
      situation: household.toPythonPackage(),
      year,
      policyengineVersion,
    });
  }

  test('given a US household with two marital units then they are a list of groups naming their members, and a group holding everyone is one mapping', () => {
    expect(argumentsOf(TEST_COUNTRIES.US, COMPLEX_HOUSEHOLD)).toEqual({
      reason: null,
      arguments: {
        people: [
          { name: 'you', inputs: { age: 35, employment_income: 55000 } },
          { name: 'your_partner', inputs: { age: 33, employment_income: 45000 } },
          { name: 'child_1', inputs: { age: 8 } },
        ],
        groups: [
          {
            argument: 'marital_unit',
            form: 'list',
            groups: [
              { name: 'your marital unit', members: [0, 1], inputs: {} },
              { name: "child_1's marital unit", members: [2], inputs: {} },
            ],
          },
          { argument: 'household', form: 'mapping', inputs: { state_code: 'CA' } },
        ],
      },
    });
  });

  test('given an input the simulation service removes before calculating then it is left out, as the service leaves it out', () => {
    const calculation = argumentsOf(TEST_COUNTRIES.US, HOUSEHOLD_WITH_REMOVED_INPUT);

    expect(calculation.arguments?.people[2]).toEqual({ name: 'child_1', inputs: { age: 8 } });
  });

  test('given a marital unit and a household no one belongs to then they are left out, as .py refuses a group with no members', () => {
    expect(argumentsOf(TEST_COUNTRIES.US, HOUSEHOLD_WITH_EMPTY_GROUPS)).toEqual(
      argumentsOf(TEST_COUNTRIES.US, COMPLEX_HOUSEHOLD)
    );
  });

  test('given a UK household with two benefit units then it gives the reason', () => {
    const household = householdWithSeparateClaimant({ age: 40 });

    expect(argumentsOf(TEST_COUNTRIES.UK, household, undefined, Number(ROLE_TEST_YEAR))).toEqual({
      arguments: null,
      reason: HOUSEHOLD_REPRODUCTION_REASONS.ONE_GROUP('benefit unit'),
    });
  });

  test('given a value for another year then it gives the reason', () => {
    expect(argumentsOf(TEST_COUNTRIES.US, MULTI_YEAR_HOUSEHOLD)).toEqual({
      arguments: null,
      reason: HOUSEHOLD_REPRODUCTION_REASONS.OTHER_PERIOD(TEST_YEARS.DEFAULT),
    });
  });

  test('given two marital units on a release that takes one of each kind then it gives the reason', () => {
    expect(
      argumentsOf(TEST_COUNTRIES.US, COMPLEX_HOUSEHOLD, HOUSEHOLD_RUN_VERSIONS.BEFORE_GROUP_LISTS)
    ).toEqual({
      arguments: null,
      reason: HOUSEHOLD_REPRODUCTION_REASONS.ONE_GROUP_ON_RELEASE(
        'marital unit',
        HOUSEHOLD_RUN_VERSIONS.BEFORE_GROUP_LISTS
      ),
    });
  });

  test.each([
    ['no .py version', null],
    ['a .py version that is not three numbers', HOUSEHOLD_RUN_VERSIONS.UNREADABLE],
  ])('given %s then it gives the reason', (_case, policyengineVersion) => {
    expect(argumentsOf(TEST_COUNTRIES.US, SIMPLE_HOUSEHOLD, policyengineVersion)).toEqual({
      arguments: null,
      reason: HOUSEHOLD_REPRODUCTION_REASONS.NO_VERSION,
    });
  });

  test('given a release with no household calculation then it gives the reason', () => {
    expect(
      argumentsOf(
        TEST_COUNTRIES.US,
        SIMPLE_HOUSEHOLD,
        HOUSEHOLD_RUN_VERSIONS.BEFORE_CALCULATE_HOUSEHOLD
      )
    ).toEqual({
      arguments: null,
      reason: HOUSEHOLD_REPRODUCTION_REASONS.NO_FUNCTION(
        HOUSEHOLD_RUN_VERSIONS.BEFORE_CALCULATE_HOUSEHOLD
      ),
    });
  });
});

describe('getHouseholdReproductionUnavailableReason on .py releases', () => {
  const reproduction = (overrides: Partial<HouseholdReproduction> = {}): HouseholdReproduction => ({
    role: 'reform',
    household: SIMPLE_HOUSEHOLD,
    policy: {},
    policyengineVersion: HOUSEHOLD_RUN_VERSIONS.POLICYENGINE,
    modelVersion: HOUSEHOLD_RUN_VERSIONS.US_PACKAGE,
    ...overrides,
  });

  test('given an earning variation on a release that cannot vary earnings then it gives the reason, and the point calculation none', () => {
    const older = reproduction({ policyengineVersion: HOUSEHOLD_RUN_VERSIONS.BEFORE_AXES });

    expect(
      getHouseholdReproductionUnavailableReason(TEST_COUNTRIES.US, older, TEST_YEARS.DEFAULT, {
        earningVariation: true,
      })
    ).toBe(HOUSEHOLD_REPRODUCTION_REASONS.NO_AXES(HOUSEHOLD_RUN_VERSIONS.BEFORE_AXES));
    expect(
      getHouseholdReproductionUnavailableReason(TEST_COUNTRIES.US, older, TEST_YEARS.DEFAULT)
    ).toBeNull();
  });

  test('given SPM settings on a release whose household calculation takes none then it gives the reason', () => {
    const spmConfig = {
      geography_kind: 'national',
      forecast_content_sha256: SPM_RECEIPT.forecast_sha256,
      scenario: SPM_RECEIPT.scenario,
    } as const;

    expect(
      getHouseholdReproductionUnavailableReason(
        TEST_COUNTRIES.US,
        reproduction({
          household: SIMPLE_HOUSEHOLD.withSPM({ geography_kind: 'national' }),
          policyengineVersion: HOUSEHOLD_RUN_VERSIONS.BEFORE_SPM,
          spmConfig,
          spmProvenance: {
            ...SPM_RECEIPT,
            runtime_versions: { 'policyengine-core': '7.1.0', 'spm-calculator': '6.1.0' },
          },
        }),
        TEST_YEARS.DEFAULT
      )
    ).toBe(HOUSEHOLD_REPRODUCTION_REASONS.NO_SPM(HOUSEHOLD_RUN_VERSIONS.BEFORE_SPM));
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

  test('given an indexed value then its indexing is kept with it', () => {
    // When
    const reform = reformDictFromV2Values([
      {
        ...storedParameterValue(CTC_BASE_AMOUNT, 3000, '2026-01-01T00:00:00Z'),
        indexing: CPI_INDEXING,
      },
      { ...storedParameterValue(INCOME_ELASTICITY, -0.05, '2026-01-01T00:00:00Z'), indexing: null },
    ]);

    // Then
    expect(reform).toEqual({
      [CTC_BASE_AMOUNT]: {
        '2026-01-01.2200-12-31': { value: 3000, indexing: CPI_INDEXING },
      },
      [INCOME_ELASTICITY]: { '2026-01-01.2200-12-31': -0.05 },
    });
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

  test('given a US state run on that release then both simulations cover the state and calculate the person outputs', () => {
    // When
    const code = getEconomyReproducibilityCode(
      economyReproduction({ policyengineVersion: EMPLOYER_PAYROLL_TAX_VERSIONS.RELEASE })
    );

    // Then
    expect(code).toContain('region = pe.us.model.get_region("state/ca")');
    const loopStart = code.indexOf('for year in [2026]:');
    expect(code.slice(loopStart + 3, loopStart + 17)).toEqual([
      '    baseline = pe.Simulation(',
      '        dataset=dataset,',
      '        tax_benefit_model_version=pe.us.model,',
      '        policy={**baseline_policy, **baseline_dynamic},',
      '        scoping_strategy=region.scoping_strategy,',
      EXPECTED_EXTRA_VARIABLES_ARGUMENT,
      '    )',
      '    reformed = pe.Simulation(',
      '        dataset=dataset,',
      '        tax_benefit_model_version=pe.us.model,',
      '        policy={**reform_policy, **reform_dynamic},',
      '        scoping_strategy=region.scoping_strategy,',
      EXPECTED_EXTRA_VARIABLES_ARGUMENT,
      '    )',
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

test('recorded bundle distinguishes releases without inventing a dataset selector', () => {
  const code = (data_version: string) =>
    getEconomyReproducibilityCode({
      ...economyReproduction(),
      policyengineBundle: { data_version, manifest_revision: 'abc' },
    });
  expect(code('1')).not.toEqual(code('2'));
  expect(code('1').join('\n')).toContain('abc');
  expect(code('1').filter((line) => !line.startsWith('#'))).toEqual(
    code('2').filter((line) => !line.startsWith('#'))
  );
});

test('current law uses one scoped simulation for total household net income', () => {
  const code = getEconomyReproducibilityCode({
    ...economyReproduction(),
    currentLawOnly: true,
    regionCode: 'state/ut',
  }).join('\n');
  expect(code.match(/pe\.Simulation\(/g)).toHaveLength(1);
  expect(code).toContain('scoping_strategy=region.scoping_strategy');
  expect(code).toContain('household_net_income');
  expect(code).not.toContain('ChangeAggregate');
});

test.each([
  economyReproduction(),
  ukEconomyReproduction({ years: [2026, 2027] }),
  economyReproduction({ regionCode: 'state/ut', stateRevenue: true }),
])('collects annual unrounded changes for $regionCode', (report) => {
  const code = getEconomyReproducibilityCode({ ...report, includeDataFrame: true }).join('\n');
  expect(code).toContain('import pandas as pd');
  expect(code).toContain(`for year in [${report.years.join(', ')}]:`);
  expect(code).toContain('    rows.append({');
  for (const key of ['year', 'tax_revenue_change', 'benefit_spending_change', 'budgetary_impact']) {
    expect(code).toContain(`"${key}": ${key},`);
  }
  expect(code.includes('"state_revenue_change": state_revenue_change,')).toBe(report.stateRevenue);
  expect(code).toContain('\ndf = pd.DataFrame(rows)');
});
