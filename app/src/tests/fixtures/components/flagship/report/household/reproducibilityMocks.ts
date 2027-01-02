/**
 * Fixtures for HouseholdReproducibility component tests
 */

import { Household } from '@/models/Household';
import type { V1HouseholdData } from '@/models/household/v1Types';
import { TEST_COUNTRIES } from '@/tests/fixtures/constants';
import type { HouseholdReproduction } from '@/utils/reproducibilityCode';

/**
 * Mock policy in v1 format for testing components
 */
export const MOCK_POLICY_V1 = {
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
 * Mock empty policy (current law)
 */
export const MOCK_EMPTY_POLICY_V1 = {
  baseline: { data: {} },
  reform: { data: {} },
};

/**
 * Mock household input for testing
 */
export const MOCK_HOUSEHOLD_INPUT: V1HouseholdData = {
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

export const MOCK_HOUSEHOLD = Household.fromV1CreationPayload(
  {
    country_id: TEST_COUNTRIES.US,
    data: MOCK_HOUSEHOLD_INPUT,
  },
  { id: 'mock-household' }
);

export const MOCK_UK_HOUSEHOLD = Household.fromV1CreationPayload(
  {
    country_id: TEST_COUNTRIES.UK,
    data: MOCK_HOUSEHOLD_INPUT,
  },
  { id: 'mock-uk-household' }
);

/** The .py version each simulation ran on: API v1 staging's (2026-12-24). */
export const MOCK_POLICYENGINE_VERSION = '6.25.2';

/**
 * Default props for HouseholdReproducibility component
 */
export const DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS = {
  countryId: TEST_COUNTRIES.US,
  year: '2024',
  simulations: [
    {
      role: 'reform',
      policyengineVersion: MOCK_POLICYENGINE_VERSION,
      modelVersion: '8.1.0',
      household: MOCK_HOUSEHOLD,
      policy: MOCK_POLICY_V1.reform.data,
    },
  ] satisfies HouseholdReproduction[],
};

/** The default props with the household's tract GEOID as 0, which stands for no code. */
export const ZERO_TRACT_REPRODUCIBILITY_PROPS = {
  ...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS,
  simulations: [
    {
      ...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS.simulations[0],
      household: MOCK_HOUSEHOLD.setGroupVariableAtYear(
        'households',
        'your household',
        'tract_geoid',
        '2024',
        0
      ),
    },
  ] satisfies HouseholdReproduction[],
};

/** Why that household can't be written as code. */
export const ZERO_TRACT_REFUSED_MESSAGE =
  'Household input.households.your household.tract_geoid in 2024 must be a string or a whole number from 1 to 99999999999, not 0';

/**
 * UK variant props for HouseholdReproducibility
 */
export const UK_HOUSEHOLD_REPRODUCIBILITY_PROPS = {
  countryId: TEST_COUNTRIES.UK,
  year: '2024',
  simulations: [
    {
      role: 'reform',
      policyengineVersion: MOCK_POLICYENGINE_VERSION,
      modelVersion: '8.1.0',
      household: MOCK_UK_HOUSEHOLD,
      policy: MOCK_POLICY_V1.reform.data,
    },
  ] satisfies HouseholdReproduction[],
};

/**
 * Expected text content for assertions
 */
export const EXPECTED_TEXT = {
  INSTRUCTION_PREFIX: 'Run the code below in a',
  PYTHON_NOTEBOOK: 'Python notebook',
  EARNING_VARIATION_LABEL: 'Include earning variation',
  COPY_LABEL: 'Copy to clipboard',
  COPIED_LABEL: 'Copied!',
  PYTHON_LABEL: 'Python',
} as const;

/**
 * Expected code snippets that should appear in the generated code
 * Note: Use regex-safe patterns (escape special chars like parentheses)
 */
export const EXPECTED_CODE_SNIPPETS = {
  POLICYENGINE_INSTALL: '%pip install "policyengine\\[[a-z]+\\]==6\\.25\\.2"',
  US_HOUSEHOLD_CALL: 'result = pe\\.us\\.calculate_household\\(',
  UK_HOUSEHOLD_CALL: 'result = pe\\.uk\\.calculate_household\\(',
  // The side's policy and dynamic, passed together as its reform.
  SIDE_REFORM: 'reform=\\{\\*\\*reform_policy, \\*\\*reform_dynamic\\}',
  PEOPLE_ARGUMENT: 'people=\\[',
} as const;

/**
 * Mock report year hook return value
 */
export const MOCK_REPORT_YEAR = '2024';

/**
 * Mock clipboard API
 */
export const createMockClipboard = () => ({
  writeText: async (_text: string) => Promise.resolve(),
});
