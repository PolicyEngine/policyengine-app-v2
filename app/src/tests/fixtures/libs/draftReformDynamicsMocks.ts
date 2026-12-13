import type { DraftProvision } from '@/libs/draftReform';

/** Where the draft in hand is stored. */
export const DRAFT_STORAGE_KEY = 'pe-draft-reform';
/** Where a UK draft waits while another country's is built. */
export const UK_DRAFT_SET_ASIDE_KEY = 'pe-draft-reform:uk';

export const SINGLE_DEDUCTION_PROVISION: DraftProvision = {
  path: 'gov.irs.deductions.standard.amount.SINGLE',
  breadcrumb: 'IRS → Standard deduction → Single',
  unit: 'currency-USD',
  baselineValue: 15000,
  value: 15000,
};

export const INCOME_ELASTICITY_PROVISION: DraftProvision = {
  path: 'gov.simulation.labor_supply_responses.elasticities.income',
  breadcrumb: 'Simulation → Labor supply responses → Elasticities → Income elasticity',
  unit: '/1',
  baselineValue: 0,
  value: -0.05,
};

export const SUBSTITUTION_ELASTICITY_PROVISION: DraftProvision = {
  path: 'gov.simulation.labor_supply_responses.elasticities.substitution',
  breadcrumb: 'Simulation → Labor supply responses → Elasticities → Substitution elasticity',
  unit: '/1',
  baselineValue: 0,
  value: 0.25,
};

export const UK_PERSONAL_ALLOWANCE_PROVISION: DraftProvision = {
  path: 'gov.hmrc.income_tax.allowances.personal_allowance.amount',
  breadcrumb: 'HMRC → Income tax → Personal allowance',
  unit: 'currency-GBP',
  baselineValue: 12570,
  value: 13000,
};

export const UK_INCOME_ELASTICITY_PROVISION: DraftProvision = {
  path: 'gov.simulation.labour_supply_responses.income_elasticity',
  breadcrumb: 'Simulation → Labour supply responses → Income elasticity',
  unit: '/1',
  baselineValue: 0,
  value: -0.1,
};

/** The dynamic parameters of these fixtures, as the catalog's dynamics category would list them. */
const TEST_DYNAMIC_PARAMETERS = new Set([
  INCOME_ELASTICITY_PROVISION.path,
  UK_INCOME_ELASTICITY_PROVISION.path,
]);

export const isTestDynamicParameter = (path: string) => TEST_DYNAMIC_PARAMETERS.has(path);

/** A draft as this browser stores it. */
export function storedDraft(
  countryId: string,
  provisions: DraftProvision[],
  dynamics?: DraftProvision[]
): string {
  return JSON.stringify({
    countryId,
    label: '',
    provisions,
    ...(dynamics ? { dynamics } : {}),
    population: { scope: 'national' },
    source: 'manual',
    startedAt: 1,
  });
}
