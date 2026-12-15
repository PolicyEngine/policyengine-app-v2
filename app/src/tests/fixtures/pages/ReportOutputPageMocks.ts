/**
 * Test fixtures for ReportOutput.page.tsx
 */

import {
  BASELINE_RESULT,
  HOUSEHOLD_YEAR,
  REFORM_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import { savedPolicyWithRemovedParameter } from '@/tests/fixtures/pages/policiesMocks';
import { MOCK_POSITIVE_IMPACT } from '@/tests/fixtures/pages/report-output/budgetary-impact/BudgetaryImpactSubPageMocks';
import {
  MOCK_GEOGRAPHY,
  MOCK_POLICY_BASELINE,
  MOCK_SIMULATION_BASELINE,
  MOCK_SIMULATION_REFORM,
} from '@/tests/fixtures/pages/report-output/SocietyWideReportOutput';
import {
  EXPECTED_INITIAL_STATE,
  TEST_ERROR_MESSAGE,
} from '@/tests/fixtures/reducers/metadataReducerMocks';
import { stateOnlyHousehold } from '@/tests/fixtures/spm/spmMocks';
import type { Geography } from '@/types/ingredients/Geography';
import type { Report } from '@/types/ingredients/Report';

export const MOCK_USER_REPORT_ID = 'test-user-report-123';
export const MOCK_REPORT_ID = 'test-report-123';

export const MOCK_USER_REPORT = {
  id: MOCK_USER_REPORT_ID,
  userId: 'test-user-1',
  label: 'Test Report',
  reportId: MOCK_REPORT_ID,
  countryId: 'us' as const,
  createdAt: '2024-01-01T12:00:00Z',
};

export const MOCK_USER_REPORT_UK = {
  id: MOCK_USER_REPORT_ID,
  userId: 'test-user-1',
  label: 'Test UK Report',
  reportId: MOCK_REPORT_ID,
  countryId: 'uk' as const,
  createdAt: '2024-01-01T12:00:00Z',
};

export const MOCK_MODEL_VERSION = '1.0.0';
export const MOCK_DATA_VERSION = '2024.1.0';

export const MOCK_REPORT_WITH_YEAR: Report = {
  id: MOCK_REPORT_ID,
  countryId: 'us',
  year: '2024',
  label: 'Test Society-Wide Report',
  simulationIds: ['sim-1', 'sim-2'],
  apiVersion: '1.0.0',
  status: 'complete',
  output: {
    model_version: MOCK_MODEL_VERSION,
    data_version: MOCK_DATA_VERSION,
  } as any,
};

export const MOCK_REPORT_UK_NATIONAL: Report = {
  id: MOCK_REPORT_ID,
  countryId: 'uk',
  year: '2024',
  label: 'Test UK National Report',
  simulationIds: ['sim-1', 'sim-2'],
  apiVersion: '1.0.0',
  status: 'complete',
  output: null,
};

/** A report can retain a policy outside the current user's saved policies. */
export const reportWithRemovedParameter = {
  userReport: MOCK_USER_REPORT,
  report: { ...MOCK_REPORT_WITH_YEAR, output: MOCK_POSITIVE_IMPACT },
  simulations: [
    MOCK_SIMULATION_BASELINE,
    { ...MOCK_SIMULATION_REFORM, policyId: savedPolicyWithRemovedParameter.policy.id },
  ],
  policies: [MOCK_POLICY_BASELINE, savedPolicyWithRemovedParameter.policy],
  households: [],
  geographies: [MOCK_GEOGRAPHY],
  userSimulations: [],
  userPolicies: [],
  userHouseholds: [],
  isLoading: false,
  error: null,
};

const household = stateOnlyHousehold().withId('saved-household');
export const pendingHouseholdReportWithRemovedParameter = {
  ...reportWithRemovedParameter,
  report: { ...MOCK_REPORT_WITH_YEAR, status: 'pending' as const, output: null },
  households: [household],
  simulations: reportWithRemovedParameter.simulations.map((simulation) => ({
    ...simulation,
    populationId: household.id,
    populationType: 'household' as const,
    status: 'pending' as const,
  })),
};

export const failedReportMetadata = {
  ...EXPECTED_INITIAL_STATE,
  currentCountry: 'us',
  error: TEST_ERROR_MESSAGE,
};

export const storedHouseholdReport = {
  ...pendingHouseholdReportWithRemovedParameter,
  report: {
    ...MOCK_REPORT_WITH_YEAR,
    year: HOUSEHOLD_YEAR,
    output: { 'sim-1': BASELINE_RESULT, 'sim-2': REFORM_RESULT },
  },
};

export const MOCK_REPORT_UK_SUBNATIONAL: Report = {
  id: MOCK_REPORT_ID,
  countryId: 'uk',
  year: '2024',
  label: 'Test UK Subnational Report',
  simulationIds: ['sim-1', 'sim-2'],
  apiVersion: '1.0.0',
  status: 'complete',
  output: null,
};

export const MOCK_SIMULATION_GEOGRAPHY = {
  id: 'sim-1',
  countryId: 'us' as const,
  populationType: 'geography' as const,
  populationId: 'us',
  policyId: 'policy-1',
  status: 'complete' as const,
  output: null,
  label: null,
  isCreated: true,
};

export const MOCK_SIMULATION_GEOGRAPHY_UK = {
  id: 'sim-1',
  countryId: 'uk' as const,
  populationType: 'geography' as const,
  populationId: 'uk',
  policyId: 'policy-1',
  status: 'complete' as const,
  output: null,
  label: null,
  isCreated: true,
};

export const MOCK_GEOGRAPHY_UK_NATIONAL: Geography = {
  id: 'uk-uk',
  countryId: 'uk',
  scope: 'national',
  geographyId: 'uk',
  name: 'United Kingdom',
};

export const MOCK_GEOGRAPHY_UK_COUNTRY: Geography = {
  id: 'uk-england',
  countryId: 'uk',
  scope: 'subnational',
  geographyId: 'country/england',
  name: 'England',
};

export const MOCK_GEOGRAPHY_UK_CONSTITUENCY: Geography = {
  id: 'uk-sheffield-central',
  countryId: 'uk',
  scope: 'subnational',
  geographyId: 'constituency/Sheffield Central',
  name: 'Sheffield Central',
};

export const MOCK_GEOGRAPHY_UK_LOCAL_AUTHORITY: Geography = {
  id: 'uk-manchester',
  countryId: 'uk',
  scope: 'subnational',
  geographyId: 'local_authority/Manchester',
  name: 'Manchester',
};

export const MOCK_SOCIETY_WIDE_OUTPUT = {
  model_version: MOCK_MODEL_VERSION,
  data_version: MOCK_DATA_VERSION,
  budget: { budgetary_impact: 1000000 },
  poverty: { poverty: { all: { baseline: 0.1, reform: 0.09 } } },
  intra_decile: { all: { 'Gain more than 5%': 0.2, 'No change': 0.8 } },
};

export const MOCK_SOCIETY_WIDE_OUTPUT_UK = {
  model_version: MOCK_MODEL_VERSION,
  data_version: MOCK_DATA_VERSION,
  budget: { budgetary_impact: 1000000 },
  poverty: { poverty: { all: { baseline: 0.1, reform: 0.09 } } },
  intra_decile: { all: { 'Gain more than 5%': 0.2, 'No change': 0.8 } },
  constituency_impact: {
    by_constituency: {},
    outcomes_by_region: {},
  },
  local_authority_impact: {
    by_local_authority: {},
  },
};
