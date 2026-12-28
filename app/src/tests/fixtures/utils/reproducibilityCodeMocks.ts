/**
 * Fixtures for reproducibilityCode utility tests
 */

import { Household } from '@/models/Household';
import type { V1HouseholdData } from '@/models/household/v1Types';
import type {
  EconomyReproduction,
  StoredParameterValue,
  UsBudgetTaxTerm,
  UsBudgetTaxVariablesEntry,
} from '@/utils/reproducibilityCode';
import { TEST_COUNTRIES } from '../constants';

/**
 * Policy format used by v1 and the reproducibility code
 */
export interface PolicyV1Format {
  baseline: { data: Record<string, any> };
  reform: { data: Record<string, any> };
}

/**
 * Test years for reproducibility code
 */
export const TEST_YEARS = {
  DEFAULT: 2024,
  PREVIOUS: 2023,
  FUTURE: 2025,
} as const;

/**
 * Policy with only reform parameters (common case)
 */
export const REFORM_ONLY_POLICY: PolicyV1Format = {
  baseline: { data: {} },
  reform: {
    data: {
      'gov.irs.credits.ctc.amount.base': {
        '2024-01-01.2100-12-31': 3000,
      },
    },
  },
};

/**
 * Simple household input for testing
 */
export const SIMPLE_HOUSEHOLD_INPUT: V1HouseholdData = {
  people: {
    you: {
      age: { 2024: 35 },
      employment_income: { 2024: 55000 },
    },
  },
  families: {
    'your family': {
      members: ['you'],
    },
  },
  marital_units: {
    'your marital unit': {
      members: ['you'],
    },
  },
  tax_units: {
    'your tax unit': {
      members: ['you'],
    },
  },
  spm_units: {
    'your spm_unit': {
      members: ['you'],
    },
  },
  households: {
    'your household': {
      members: ['you'],
      state_code: { 2024: 'CA' },
    },
  },
};

/**
 * Household input with null values (tests cleanup)
 */
export const HOUSEHOLD_INPUT_WITH_NULLS: V1HouseholdData = {
  people: {
    you: {
      age: { 2024: 35 },
      employment_income: { 2024: 55000 },
      some_null_variable: { 2024: null },
    },
  },
  families: {
    'your family': {
      members: ['you'],
    },
  },
  marital_units: {
    'your marital unit': {
      members: ['you'],
    },
  },
  tax_units: {
    'your tax unit': {
      members: ['you'],
    },
  },
  spm_units: {
    'your spm_unit': {
      members: ['you'],
    },
  },
  households: {
    'your household': {
      members: ['you'],
      state_code: { 2024: 'CA' },
    },
  },
};

/**
 * Complex household input with multiple people
 */
export const COMPLEX_HOUSEHOLD_INPUT: V1HouseholdData = {
  people: {
    you: {
      age: { 2024: 35 },
      employment_income: { 2024: 55000 },
    },
    your_partner: {
      age: { 2024: 33 },
      employment_income: { 2024: 45000 },
    },
    child_1: {
      age: { 2024: 8 },
    },
  },
  families: {
    'your family': {
      members: ['you', 'your_partner', 'child_1'],
    },
  },
  marital_units: {
    'your marital unit': {
      members: ['you', 'your_partner'],
    },
    "child_1's marital unit": {
      members: ['child_1'],
    },
  },
  tax_units: {
    'your tax unit': {
      members: ['you', 'your_partner', 'child_1'],
    },
  },
  spm_units: {
    'your spm_unit': {
      members: ['you', 'your_partner', 'child_1'],
    },
  },
  households: {
    'your household': {
      members: ['you', 'your_partner', 'child_1'],
      state_code: { 2024: 'CA' },
    },
  },
};

export const SIMPLE_HOUSEHOLD = Household.fromV1CreationPayload(
  {
    country_id: TEST_COUNTRIES.US,
    data: SIMPLE_HOUSEHOLD_INPUT,
  },
  { id: 'simple-household' }
);

export const UK_SIMPLE_HOUSEHOLD = Household.fromV1CreationPayload(
  {
    country_id: TEST_COUNTRIES.UK,
    data: SIMPLE_HOUSEHOLD_INPUT,
  },
  { id: 'uk-simple-household' }
);

export const HOUSEHOLD_WITH_NULLS = Household.fromV1CreationPayload(
  {
    country_id: TEST_COUNTRIES.US,
    data: HOUSEHOLD_INPUT_WITH_NULLS,
  },
  { id: 'household-with-nulls' }
);

export const COMPLEX_HOUSEHOLD = Household.fromV1CreationPayload(
  {
    country_id: TEST_COUNTRIES.US,
    data: COMPLEX_HOUSEHOLD_INPUT,
  },
  { id: 'complex-household' }
);

/**
 * Expected Colab links
 */
export const EXPECTED_COLAB_LINKS = {
  US: 'https://colab.research.google.com/drive/1hqA9a2LrNj2leJ9YtXXC3xyaCXQ7mwUW?usp=sharing',
  UK: 'https://colab.research.google.com/drive/16h6v-EAYk5n4qZ4krXbmFG4_oKAaflo9#scrollTo=TBTIupkjIThF',
} as const;

/**
 * Expected Python imports for different scenarios
 */
export const EXPECTED_IMPORTS = {
  US_HOUSEHOLD: 'from policyengine_us import Simulation',
  UK_HOUSEHOLD: 'from policyengine_uk import Simulation',
  REFORM_IMPORT: 'from policyengine_core.reforms import Reform',
  NUMPY_IMPORT: 'import numpy as np',
} as const;

export const MULTI_YEAR_HOUSEHOLD = Household.fromV1CreationPayload({
  country_id: TEST_COUNTRIES.US,
  data: {
    people: {
      'true-null-person': {
        age: { 2023: 34, 2024: null },
        employment_income: { 2024: 50000 },
      },
    },
    households: {
      'false-household': {
        members: ['true-null-person'],
        county_fips: { 2023: '06037', 2024: null },
        state_code: { 2024: 'CA' },
      },
    },
  },
});

/**
 * Policy with Infinity values (tests numpy import)
 */
export const POLICY_WITH_INFINITY: PolicyV1Format = {
  baseline: { data: {} },
  reform: {
    data: {
      'gov.irs.credits.ctc.phase_out.threshold.joint': {
        '2024-01-01.2100-12-31': Infinity,
      },
    },
  },
};

/**
 * Policy with negative Infinity values
 */
export const POLICY_WITH_NEGATIVE_INFINITY: PolicyV1Format = {
  baseline: { data: {} },
  reform: {
    data: {
      'gov.some.parameter': {
        '2024-01-01.2100-12-31': -Infinity,
      },
    },
  },
};

export const POLICY_WITH_STRING_INFINITY: PolicyV1Format = {
  baseline: {
    data: {
      'gov.irs.credits.ctc.phase_out.threshold.joint': { '2024-01-01.2100-12-31': 'Infinity' },
    },
  },
  reform: { data: {} },
};

/* API v2 economy reports' code (getEconomyReproducibilityCode). */

/** The Child Tax Credit's base amount, which the reform raises. */
export const CTC_BASE_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
/** The labour supply response's income elasticity: a dynamic parameter. */
export const INCOME_ELASTICITY = 'gov.simulation.labor_supply_responses.elasticities.income';
/** The labour supply response's substitution elasticity: another dynamic parameter. */
export const SUBSTITUTION_ELASTICITY =
  'gov.simulation.labor_supply_responses.elasticities.substitution.all';
/** The Child Tax Credit's phase-out threshold for joint filers, which a baseline can lift. */
export const CTC_PHASE_OUT_JOINT = 'gov.irs.credits.ctc.phase_out.threshold.joint';

/** The versions a run of an API v2 economy report records. */
export const ECONOMY_RUN_VERSIONS = {
  POLICYENGINE: '6.28.2',
  US_PACKAGE: '1.587.0',
  UK_PACKAGE: '2.180.0',
  /** The last .py version whose UK runs may have used the earlier UK budget figure. */
  UK_EARLIER_BUDGET: '6.20.4',
  /** The first .py version whose UK runs used today's UK budget figure. */
  UK_CURRENT_BUDGET: '6.20.5',
  /** A version that isn't three numbers. */
  UNREADABLE: '6.28.2rc1',
} as const;

export const ECONOMY_DATASETS = {
  US: 'enhanced_cps_2024',
  UK: 'enhanced_frs_2023_24',
} as const;

/** A stored value of a policy or dynamic, as API v2 returns it. */
export function storedParameterValue(
  parameterName: string,
  value: unknown,
  startDate: string,
  endDate: string | null = null
): StoredParameterValue {
  return { parameter_name: parameterName, value, start_date: startDate, end_date: endDate };
}

/** A reform raising the Child Tax Credit to $3,000 from 2026, with no end. */
export const CTC_REFORM_POLICY = { [CTC_BASE_AMOUNT]: { '2026-01-01.2200-12-31': 3000 } };
/** A dynamic with an income elasticity of -0.05 from 2026, with no end. */
export const INCOME_ELASTICITY_DYNAMIC = {
  [INCOME_ELASTICITY]: { '2026-01-01.2200-12-31': -0.05 },
};

/** A US report for California in 2026 whose reform has a policy and a dynamic. */
export function economyReproduction(
  overrides: Partial<EconomyReproduction> = {}
): EconomyReproduction {
  return {
    countryId: TEST_COUNTRIES.US,
    regionCode: 'state/ca',
    datasetName: ECONOMY_DATASETS.US,
    years: [2026],
    policyengineVersion: ECONOMY_RUN_VERSIONS.POLICYENGINE,
    countryPackageVersion: ECONOMY_RUN_VERSIONS.US_PACKAGE,
    options: {},
    baseline: { policy: {}, dynamic: {} },
    reform: { policy: CTC_REFORM_POLICY, dynamic: INCOME_ELASTICITY_DYNAMIC },
    stateRevenue: false,
    ...overrides,
  };
}

/** The same report for the whole UK, on today's UK budget figure. */
export function ukEconomyReproduction(
  overrides: Partial<EconomyReproduction> = {}
): EconomyReproduction {
  return economyReproduction({
    countryId: TEST_COUNTRIES.UK,
    regionCode: 'uk',
    datasetName: ECONOMY_DATASETS.UK,
    countryPackageVersion: ECONOMY_RUN_VERSIONS.UK_PACKAGE,
    reform: {
      policy: {
        'gov.hmrc.income_tax.allowances.personal_allowance.amount': {
          '2026-01-01.2200-12-31': 15000,
        },
      },
      dynamic: {},
    },
    ...overrides,
  });
}

/** The function every report's code adds up its budget figure with, on .py's `ChangeAggregate`. */
export const EXPECTED_CHANGE_FUNCTION = [
  'def change(baseline, reformed, variable):',
  '    """The weighted total of the reform\'s values minus the baseline\'s."""',
  '    aggregate = ChangeAggregate(',
  '        baseline_simulation=baseline,',
  '        reform_simulation=reformed,',
  '        variable=variable,',
  '        aggregate_type=ChangeAggregateType.SUM,',
  '    )',
  '    aggregate.run()',
  '    return aggregate.result',
];

/** The code of the US California report (the design's example). */
export const EXPECTED_US_STATE_ECONOMY_CODE = [
  '# Run this block in a fresh Python notebook.',
  `%pip install "policyengine[us]==${ECONOMY_RUN_VERSIONS.POLICYENGINE}" "policyengine-us==${ECONOMY_RUN_VERSIONS.US_PACKAGE}"`,
  'import policyengine as pe',
  'from policyengine.outputs import ChangeAggregate, ChangeAggregateType',
  '',
  'baseline_policy = {}',
  'baseline_dynamic = {}',
  '',
  'reform_policy = {',
  `  "${CTC_BASE_AMOUNT}": {`,
  '    "2026-01-01.2200-12-31": 3000',
  '  }',
  '}',
  'reform_dynamic = {',
  `  "${INCOME_ELASTICITY}": {`,
  '    "2026-01-01.2200-12-31": -0.05',
  '  }',
  '}',
  '',
  'region = pe.us.model.get_region("state/ca")',
  '',
  '',
  ...EXPECTED_CHANGE_FUNCTION,
  '',
  '',
  'for year in [2026]:',
  `    datasets = pe.us.ensure_datasets(years=[year], datasets=["${ECONOMY_DATASETS.US}"])`,
  '    dataset = next(iter(datasets.values()))',
  '    baseline = pe.Simulation(',
  '        dataset=dataset,',
  '        tax_benefit_model_version=pe.us.model,',
  '        policy={**baseline_policy, **baseline_dynamic},',
  '        scoping_strategy=region.scoping_strategy,',
  '    )',
  '    reformed = pe.Simulation(',
  '        dataset=dataset,',
  '        tax_benefit_model_version=pe.us.model,',
  '        policy={**reform_policy, **reform_dynamic},',
  '        scoping_strategy=region.scoping_strategy,',
  '    )',
  '    baseline.ensure()',
  '    reformed.ensure()',
  '    tax_revenue_change = change(baseline, reformed, "household_tax")',
  '    benefit_spending_change = change(baseline, reformed, "household_benefits")',
  '    print(year, "budgetary impact:", round(tax_revenue_change - benefit_spending_change))',
];

/** The same California report of current law alone, whose reform side isn't read. */
export function currentLawEconomyReproduction(
  overrides: Partial<EconomyReproduction> = {}
): EconomyReproduction {
  return economyReproduction({ currentLawAlone: true, reform: null, ...overrides });
}

/** The code of a California report of current law alone: one simulation, and its total net income. */
export const EXPECTED_US_STATE_CURRENT_LAW_CODE = [
  '# Run this block in a fresh Python notebook.',
  `%pip install "policyengine[us]==${ECONOMY_RUN_VERSIONS.POLICYENGINE}" "policyengine-us==${ECONOMY_RUN_VERSIONS.US_PACKAGE}"`,
  'import policyengine as pe',
  'from policyengine.outputs import Aggregate, AggregateType',
  '',
  'baseline_policy = {}',
  'baseline_dynamic = {}',
  '',
  'region = pe.us.model.get_region("state/ca")',
  '',
  'for year in [2026]:',
  `    datasets = pe.us.ensure_datasets(years=[year], datasets=["${ECONOMY_DATASETS.US}"])`,
  '    dataset = next(iter(datasets.values()))',
  '    baseline = pe.Simulation(',
  '        dataset=dataset,',
  '        tax_benefit_model_version=pe.us.model,',
  '        policy={**baseline_policy, **baseline_dynamic},',
  '        scoping_strategy=region.scoping_strategy,',
  '    )',
  '    baseline.ensure()',
  '    net_income = Aggregate(',
  '        simulation=baseline,',
  '        variable="household_net_income",',
  '        entity="household",',
  '        aggregate_type=AggregateType.SUM,',
  '    )',
  '    net_income.run()',
  '    print(year, "total household net income:", round(net_income.result))',
];

/** The variables a UK report's code asks .py for beyond its default outputs. */
export const EXPECTED_UK_EXTRA_VARIABLES = [
  "# Variables the budgetary impact adds up that policyengine.py doesn't calculate by default.",
  'extra_variables = {',
  '  "household": [',
  '    "gov_tax",',
  '    "other_public_spending_budget_change"',
  '  ],',
  '  "person": [',
  '    "lifetime_isa_bonus"',
  '  ]',
  '}',
];

/** The argument that asks for those variables, in each simulation. */
export const EXPECTED_EXTRA_VARIABLES_ARGUMENT = '        extra_variables=extra_variables,';

/** The rows that add up a UK report's budget figure, as the simulation service does. */
export const EXPECTED_UK_BUDGET_ROWS = [
  '    baseline.ensure()',
  '    reformed.ensure()',
  '    tax_revenue_change = change(baseline, reformed, "gov_tax")',
  '    benefit_spending_change = (',
  '        change(baseline, reformed, "household_benefits")',
  '        + change(baseline, reformed, "lifetime_isa_bonus")',
  '        + change(baseline, reformed, "other_public_spending_budget_change")',
  '    )',
];

/** The rows that print a US state report's state revenue change for one year. */
export const EXPECTED_STATE_REVENUE_ROWS = [
  '    state_revenue = ChangeAggregate(',
  '        baseline_simulation=baseline,',
  '        reform_simulation=reformed,',
  '        variable="household_state_income_tax",',
  '        entity="household",',
  '        aggregate_type=ChangeAggregateType.SUM,',
  '    )',
  '    state_revenue.run()',
  '    state_revenue_change = state_revenue.result',
  `    # The overview's "Annual state revenue loss" (when negative), "gain" or "change".`,
  '    print(year, "state revenue change:", round(state_revenue_change))',
];

/** The first .py version, in the test table below, whose US budget figure counts a second tax. */
export const SECOND_TAX_ENTRY_VERSION = '6.30.0';

/** The tax every US budget figure counts: the change in each household's taxes. */
export const HOUSEHOLD_TAX_TERM: UsBudgetTaxTerm = {
  entity: 'household',
  variable: 'household_tax',
};
/** A second US tax, on each person, that the test table adds from that version. */
export const PERSON_TAX_TERM: UsBudgetTaxTerm = {
  entity: 'person',
  variable: 'employer_social_security_tax',
};

/** A table of US budget tax terms with two entries, for tests. */
export const TWO_ENTRY_US_TAX_TABLE: readonly UsBudgetTaxVariablesEntry[] = [
  { fromVersion: '0.0.0', terms: [HOUSEHOLD_TAX_TERM] },
  { fromVersion: SECOND_TAX_ENTRY_VERSION, terms: [HOUSEHOLD_TAX_TERM, PERSON_TAX_TERM] },
];

/**
 * .py versions around the first release whose US budget figure counts federal
 * employer payroll tax (the second entry of `US_BUDGET_TAX_VARIABLES`).
 */
export const EMPLOYER_PAYROLL_TAX_VERSIONS = {
  /** The first release that counts federal employer payroll tax. */
  RELEASE: '6.28.9',
  /** A later patch release, whose last number has two digits. */
  LATER_PATCH: '6.28.10',
  /** The .py release just before it on PyPI. */
  BEFORE_RELEASE: '6.28.8',
  /** The .py version API v1 ran on when the entry was added. */
  API_V1: '6.25.2',
} as const;

/** The tax terms of a US budget figure from that release on. */
export const EMPLOYER_PAYROLL_TAX_TERMS: readonly UsBudgetTaxTerm[] = [
  HOUSEHOLD_TAX_TERM,
  { entity: 'person', variable: 'employer_social_security_tax' },
  { entity: 'person', variable: 'employer_medicare_tax' },
  { entity: 'person', variable: 'employer_federal_unemployment_tax' },
];

/** The variables a US run's code on that release asks .py for beyond its default outputs. */
export const EXPECTED_EMPLOYER_PAYROLL_TAX_EXTRA_VARIABLES = [
  "# Variables the budgetary impact adds up that policyengine.py doesn't calculate by default.",
  'extra_variables = {',
  '  "person": [',
  '    "employer_social_security_tax",',
  '    "employer_medicare_tax",',
  '    "employer_federal_unemployment_tax"',
  '  ]',
  '}',
];

/** One year of a US run on that release: from running both simulations to the benefit spending change. */
export const EXPECTED_EMPLOYER_PAYROLL_TAX_ROWS = [
  '    baseline.ensure()',
  '    reformed.ensure()',
  '    tax_revenue_change = (',
  '        change(baseline, reformed, "household_tax")',
  '        + change(baseline, reformed, "employer_social_security_tax")',
  '        + change(baseline, reformed, "employer_medicare_tax")',
  '        + change(baseline, reformed, "employer_federal_unemployment_tax")',
  '    )',
  '    benefit_spending_change = change(baseline, reformed, "household_benefits")',
];

/** The code of a US nationwide report for 2026 on that release, with the California report's policy and dynamic. */
export const EXPECTED_US_NATIONWIDE_EMPLOYER_PAYROLL_TAX_CODE = [
  '# Run this block in a fresh Python notebook.',
  `%pip install "policyengine[us]==${EMPLOYER_PAYROLL_TAX_VERSIONS.RELEASE}" "policyengine-us==${ECONOMY_RUN_VERSIONS.US_PACKAGE}"`,
  'import policyengine as pe',
  'from policyengine.outputs import ChangeAggregate, ChangeAggregateType',
  '',
  'baseline_policy = {}',
  'baseline_dynamic = {}',
  '',
  'reform_policy = {',
  `  "${CTC_BASE_AMOUNT}": {`,
  '    "2026-01-01.2200-12-31": 3000',
  '  }',
  '}',
  'reform_dynamic = {',
  `  "${INCOME_ELASTICITY}": {`,
  '    "2026-01-01.2200-12-31": -0.05',
  '  }',
  '}',
  '',
  ...EXPECTED_EMPLOYER_PAYROLL_TAX_EXTRA_VARIABLES,
  '',
  '',
  ...EXPECTED_CHANGE_FUNCTION,
  '',
  '',
  'for year in [2026]:',
  `    datasets = pe.us.ensure_datasets(years=[year], datasets=["${ECONOMY_DATASETS.US}"])`,
  '    dataset = next(iter(datasets.values()))',
  '    baseline = pe.Simulation(',
  '        dataset=dataset,',
  '        tax_benefit_model_version=pe.us.model,',
  '        policy={**baseline_policy, **baseline_dynamic},',
  EXPECTED_EXTRA_VARIABLES_ARGUMENT,
  '    )',
  '    reformed = pe.Simulation(',
  '        dataset=dataset,',
  '        tax_benefit_model_version=pe.us.model,',
  '        policy={**reform_policy, **reform_dynamic},',
  EXPECTED_EXTRA_VARIABLES_ARGUMENT,
  '    )',
  ...EXPECTED_EMPLOYER_PAYROLL_TAX_ROWS,
  '    print(year, "budgetary impact:", round(tax_revenue_change - benefit_spending_change))',
];

/* API v2 household reports' code (getHouseholdReproducibilityCode on .py's calculate_household). */

/** The .py releases a household block is written for: API v1 staging's (2026-12-24), and earlier ones. */
export const HOUSEHOLD_RUN_VERSIONS = {
  POLICYENGINE: '6.25.2',
  US_PACKAGE: '2.2.3',
  UK_PACKAGE: '3.0.1',
  /** The last release whose US household calculation takes one group of each kind. */
  BEFORE_GROUP_LISTS: '6.16.1',
  /** A release whose US household calculation takes no SPM settings. */
  BEFORE_SPM: '5.2.0',
  /** The last release whose household calculation can't vary earnings. */
  BEFORE_AXES: '4.18.0',
  /** A release with no household calculation. */
  BEFORE_CALCULATE_HOUSEHOLD: '4.0.0',
  /** A version that isn't three numbers. */
  UNREADABLE: '6.25.2rc1',
} as const;

/** The import every household block starts with. */
export const PE_IMPORT = 'import policyengine as pe';

/** A dynamic whose income elasticity has no bound, which the code writes as `np.inf`. */
export const INFINITE_DYNAMIC = {
  [INCOME_ELASTICITY]: { '2026-01-01.2200-12-31': Infinity },
};

/**
 * The reform block of SIMPLE_HOUSEHOLD in 2024 whose side has the CTC
 * reform and the income elasticity dynamic: one person, a household that
 * sets its state, and the side's values as one reform.
 */
export const EXPECTED_HOUSEHOLD_CODE_WITH_DYNAMIC = [
  '# Reform point calculation',
  '# Run this block in a fresh Python notebook.',
  `%pip install "policyengine[us]==${HOUSEHOLD_RUN_VERSIONS.POLICYENGINE}" "policyengine-us==${HOUSEHOLD_RUN_VERSIONS.US_PACKAGE}"`,
  '',
  PE_IMPORT,
  '',
  'reform_policy = {',
  `  "${CTC_BASE_AMOUNT}": {`,
  '    "2026-01-01.2200-12-31": 3000',
  '  }',
  '}',
  'reform_dynamic = {',
  `  "${INCOME_ELASTICITY}": {`,
  '    "2026-01-01.2200-12-31": -0.05',
  '  }',
  '}',
  '',
  'result = pe.us.calculate_household(',
  '    people=[',
  '        {  # you',
  '            "age": 35,',
  '            "employment_income": 55000,',
  '        },',
  '    ],',
  '    household={',
  '        "state_code": "CA",',
  '    },',
  '    year=2024,',
  '    reform={**reform_policy, **reform_dynamic},',
  ')',
  'print(result.household.household_net_income)',
];

/**
 * The complex household with an input the simulation service removes before
 * calculating (`medical_out_of_pocket_expenses`, removed from policyengine-us).
 */
export const HOUSEHOLD_WITH_REMOVED_INPUT = Household.fromV1CreationPayload(
  {
    country_id: TEST_COUNTRIES.US,
    data: {
      ...COMPLEX_HOUSEHOLD_INPUT,
      people: {
        ...COMPLEX_HOUSEHOLD_INPUT.people,
        child_1: { age: { 2024: 8 }, medical_out_of_pocket_expenses: { 2024: 1200 } },
      },
    },
  },
  { id: 'household-with-removed-input' }
);

/** The complex household with a marital unit and a household no one belongs to, which .py refuses. */
export const HOUSEHOLD_WITH_EMPTY_GROUPS = Household.fromV1CreationPayload(
  {
    country_id: TEST_COUNTRIES.US,
    data: {
      ...COMPLEX_HOUSEHOLD_INPUT,
      marital_units: {
        ...COMPLEX_HOUSEHOLD_INPUT.marital_units,
        'empty marital unit': { members: [] },
      },
      households: {
        ...COMPLEX_HOUSEHOLD_INPUT.households,
        'empty household': { members: [] },
      },
    },
  },
  { id: 'household-with-empty-groups' }
);

/**
 * The order a calculation took the complex household's people in, as a
 * stored API v2 household lists them, with "you" second.
 */
export const COMPLEX_HOUSEHOLD_STORED_ORDER = ['child_1', 'you', 'your_partner'] as const;
