import type { MetadataState } from '@/types/metadata';
import { getParameterNamedParts } from '@/utils/householdValues';

/**
 * The parts of totals the country models sum in a formula, so their
 * metadata names none: the household's benefits, and the UK's taxes. A
 * household report calculates them with the totals. The net income
 * breakdown doesn't list them: it stops at such a total.
 */
const FORMULA_PARTS: Record<string, Record<string, string[]>> = {
  uk: {
    household_benefits: [
      'universal_credit',
      'child_benefit',
      'pension_credit',
      'housing_benefit',
      'child_tax_credit',
      'working_tax_credit',
      'income_support',
      'esa_income',
      'esa_contrib',
      'jsa_income',
      'jsa_contrib',
      'state_pension',
      'pip',
      'dla',
      'attendance_allowance',
      'carers_allowance',
      'scottish_child_payment',
      'tax_free_childcare',
      'council_tax_reduction',
      'winter_fuel_allowance',
      'energy_bills_rebate',
      'maternity_allowance',
      'incapacity_benefit',
      'sda',
      'iidb',
      'afcs',
      'bsp',
    ],
    household_tax: ['income_tax', 'national_insurance', 'council_tax', 'vat', 'fuel_duty'],
  },
  us: {
    household_benefits: [
      'snap',
      'tanf',
      'ssi',
      'wic',
      'social_security',
      'unemployment_compensation',
      'free_school_meals',
      'reduced_price_school_meals',
      'lifeline',
      'acp',
      'head_start',
      'early_head_start',
    ],
  },
};

/**
 * A variable's parts as the net income breakdown reads them: a list, or a
 * parameter naming one (on the v2 routes from the catalog's part values,
 * as the parameter list holds only what has loaded).
 */
function parts(list: unknown, metadata: MetadataState, year: string): string[] {
  if (Array.isArray(list)) {
    return list;
  }
  if (typeof list === 'string') {
    return getParameterNamedParts(
      list,
      `${year}-01-01`,
      metadata.parameters,
      metadata.v2PartParameterValues
    );
  }
  return [];
}

/**
 * A variable's parts in net income's tree: its adds and subtracts, or, for
 * a total the model calculates by a formula, its FORMULA_PARTS.
 */
function treeParts(
  name: string,
  countryId: string,
  metadata: MetadataState,
  year: string
): string[] {
  const variable = metadata.variables[name];
  const listed = [
    ...parts(variable.adds, metadata, year),
    ...parts(variable.subtracts, metadata, year),
  ];
  return listed.length > 0 ? listed : (FORMULA_PARTS[countryId]?.[name] ?? []);
}

/**
 * Every variable in net income's tree: through each variable's adds and
 * subtracts (a parameter-named list read at the year), as the net income
 * breakdown follows them, and the FORMULA_PARTS of a total the model
 * calculates by a formula. Only variables the model has; net income first.
 */
export function netIncomeTreeVariables(
  countryId: string,
  metadata: MetadataState,
  year: string
): string[] {
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (!metadata.variables[name] || seen.has(name)) {
      return;
    }
    seen.add(name);
    treeParts(name, countryId, metadata, year).forEach(visit);
  };
  visit('household_net_income');
  return [...seen];
}
