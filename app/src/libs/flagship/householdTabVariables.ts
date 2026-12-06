import { netIncomeTreeVariables } from '@/libs/flagship/householdProgrammeChanges';
import { householdResultRowVariables } from '@/libs/flagship/householdRun';
import type { MetadataState } from '@/types/metadata';

/**
 * The variables app v3's Household tab reads from a household's
 * calculation under one policy, which is all API v2 is asked to calculate:
 * net income and its whole tree (the net income breakdown and the
 * programmes a reform changes), each summary and programme row's variable,
 * and the marginal tax rate the marginal tax rate chart marks at the
 * household's own earnings. Only variables the model has, each once.
 */
export function householdTabVariables(
  countryId: string,
  year: string,
  metadata: MetadataState
): string[] {
  const requested = new Set([
    ...netIncomeTreeVariables(countryId, metadata, year),
    ...householdResultRowVariables(countryId),
    'marginal_tax_rate',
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
