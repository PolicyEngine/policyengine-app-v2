import metadataReducer from '@/reducers/metadataReducer';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { Simulation } from '@/types/ingredients/Simulation';
import { NATIONAL_SPM, SPM_RECEIPT, SPM_TEST_YEAR } from './spmMocks';

// Synthetic inputs/receipts for UI integration tests; never published artifacts or results.
export const reviewMetadata = {
  ...metadataReducer(undefined, { type: 'test/init' }),
  currentCountry: 'us',
  version: 'test-model',
  spm: { available: true },
  variables: {
    employment_income: { entity: 'person', label: 'Employment income', isInputVariable: true },
    marginal_tax_rate: { entity: 'person', label: 'Marginal tax rate' },
    household_net_income: { entity: 'household', label: 'Net income' },
  },
  parameters: {
    'gov.irs.credits.ctc.amount.base': {
      label: 'Child tax credit base amount',
      type: 'parameter' as const,
      parameter: 'gov.irs.credits.ctc.amount.base',
      unit: 'currency-USD',
      values: { '2026-01-01': 2800 },
    },
  },
  entities: { person: { plural: 'people' }, household: { plural: 'households' } },
};

export function reviewOutput(
  role: 'baseline' | 'reform',
  variation = false
): HouseholdCalculationOutput {
  const value = (point: number) => ({
    [SPM_TEST_YEAR]: variation ? Array(401).fill(point) : point,
  });
  return {
    id: `review-${role}`,
    countryId: 'us',
    spmConfig: NATIONAL_SPM,
    spmProvenance: { ...SPM_RECEIPT, forecast_id: `test-${role}-${variation ? 'axes' : 'point'}` },
    householdData: {
      people: { you: { employment_income: value(30000), marginal_tax_rate: value(0.2) } },
      households: { household: { members: ['you'], household_net_income: value(25000) } },
    },
  };
}

export const reviewSimulations: Simulation[] = ['baseline', 'reform'].map((role) => ({
  id: `simulation-${role}`,
  label: role,
  countryId: 'us',
  policyId: `policy-${role}`,
  populationId: `review-${role}`,
  populationType: 'household',
  isCreated: true,
  status: 'complete',
  output: null,
}));
