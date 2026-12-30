import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import type { MetadataState } from '@/types/metadata';
import { compareParts, type Membership, type PartPolicies } from '@/utils/householdValues';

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
 * A variable's parts in net income's tree: its adds and subtracts, or, for
 * a total the model calculates by a formula, its FORMULA_PARTS.
 */
function treeParts(
  name: string,
  countryId: string,
  metadata: MetadataState,
  year: string,
  policies?: PartPolicies
) {
  const variable = metadata.variables[name];
  const listed = [
    ...compareParts(variable.adds, year, metadata, policies),
    ...compareParts(variable.subtracts, year, metadata, policies),
  ];
  if (
    listed.length ||
    typeof variable.adds === 'string' ||
    typeof variable.subtracts === 'string'
  ) {
    return listed;
  }
  return (FORMULA_PARTS[countryId]?.[name] ?? []).map((part) => ({ part, membership: undefined }));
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
  year: string,
  policies?: PartPolicies,
  membershipChanges?: Map<string, Membership>
): string[] {
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (!metadata.variables[name] || seen.has(name)) {
      return;
    }
    seen.add(name);
    for (const { part, membership } of treeParts(name, countryId, metadata, year, policies)) {
      if (membership && metadata.variables[part]) {
        membershipChanges?.set(part, membership);
      }
      visit(part);
    }
  };
  visit('household_net_income');
  return [...seen];
}

/** Name membership changes without reallocating any of the run's effects. */
export function explainHouseholdChanges(
  run: FlagshipHouseholdRun,
  countryId: string,
  year: string,
  metadata: MetadataState,
  policies: PartPolicies
): FlagshipHouseholdRun {
  if (!policies.baseline?.parameters?.length && !policies.reform?.parameters?.length) {
    return run;
  }
  const membership = new Map<string, Membership>();
  netIncomeTreeVariables(countryId, metadata, year, policies, membership);
  const labels = new Map<string, string>();
  for (const [part, change] of membership) {
    const data = change === 'includes' ? run.reform : run.baseline;
    // A part can be calculated on any entity, including multiple benefit units.
    const groups: (typeof data.people)[] = Object.values(data);
    const paid = groups.some((group) =>
      Object.values(group ?? {}).some((unit) => {
        const values = unit[part];
        const amount =
          values && typeof values === 'object' && !Array.isArray(values) && values[year];
        return typeof amount === 'number' && amount !== 0;
      })
    );
    if (paid) {
      labels.set(part, `The reform ${change} ${metadata.variables[part].label}`);
    }
  }
  if (!labels.size) {
    return run;
  }
  const changes = run.changes.map((line) => {
    const key = line.variable ?? line.id;
    const label = labels.get(key);
    labels.delete(key);
    return label ? { ...line, label } : line;
  });
  // An unchanged payment can be accounted for in a remainder, with no row of its own.
  return { ...run, changes, explanations: [...labels.values()] };
}
