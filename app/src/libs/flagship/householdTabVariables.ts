import { netIncomeTreeVariables } from '@/libs/flagship/householdProgrammeChanges';
import { householdResultRowVariables } from '@/libs/flagship/householdRun';
import type { MetadataState } from '@/types/metadata';
import type { PartPolicies } from '@/utils/householdValues';

/**
 * The variables app v3's household report shows first (its Summary, and
 * the net income breakdown) from a household's calculation under one
 * policy, which is all its household report is asked to calculate: net
 * income and its whole tree (the net income breakdown and the programmes a
 * reform changes) and each summary and programme row's variable. The
 * marginal tax rate the marginal tax rate chart marks at the household's
 * own earnings is that chart's own calculation (MARGINAL_TAX_RATE_AT_EARNINGS).
 * Only variables the model has, each once.
 */
export function householdTabVariables(
  countryId: string,
  year: string,
  metadata: MetadataState,
  policies?: PartPolicies
): string[] {
  const requested = new Set([
    ...netIncomeTreeVariables(countryId, metadata, year, policies),
    ...householdResultRowVariables(countryId),
  ]);
  return [...requested].filter((name) => metadata.variables[name]);
}

/**
 * The variables the variation charts read across earnings: net income (the
 * earnings variation's default), the marginal tax rate, and the earnings
 * varied. A variable a reader picks beyond these is calculated when picked.
 */
export const HOUSEHOLD_VARIATION_VARIABLES: readonly string[] = [
  'household_net_income',
  'marginal_tax_rate',
  'employment_income',
];

/**
 * What the marginal tax rate chart asks for at the household's own
 * earnings, beside the variation: the rate, and the earnings it is marked
 * at. A calculation of its own, so the household report's first view
 * needn't calculate it.
 */
export const MARGINAL_TAX_RATE_AT_EARNINGS: readonly string[] = [
  'marginal_tax_rate',
  'employment_income',
];
