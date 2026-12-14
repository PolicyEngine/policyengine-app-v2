import { createHousehold } from '@/api/household';
import {
  fetchHouseholdCalculationWithBundle,
  type HouseholdCalculationResult,
} from '@/api/householdCalculation';
import type { PolicyEngineBundle } from '@/api/societyWideCalculation';
import type { CountryId } from '@/libs/countries';
import type { V1HouseholdCreateEnvelope } from '@/models/household/v1Types';
import type { HouseholdCalculationData } from '@/types/calculation/household';
import type { SPMProvenance, SPMSelection } from '@/types/spm';

/**
 * A household run for the flagship report: a household built in the
 * household builder, run under the report's baseline and reform policies
 * for the report's year, in the household's own country, through API v1's
 * household routes, as the older household flow uses them: create the
 * household, then calculate it under each policy.
 */

/** A change smaller than a dollar (or a pound) reads as no change. */
const NEGLIGIBLE = 1;

type EntityPlural = 'people' | 'households' | 'tax_units' | 'spm_units' | 'benunits';

/** The app's camel-case keys, for results already in the app's shape. */
const APP_KEYS: Record<EntityPlural, string> = {
  people: 'people',
  households: 'households',
  tax_units: 'taxUnits',
  spm_units: 'spmUnits',
  benunits: 'benunits',
};

/**
 * A variable's total across every entity of its kind in a calculated
 * household, in one year; null when the result does not carry it. The
 * API answers in its own snake-case keys ("tax_units").
 */
export function readHouseholdTotal(
  result: HouseholdCalculationData,
  entity: EntityPlural,
  variable: string,
  year: string
): number | null {
  const groups = result as unknown as Record<string, Record<string, unknown> | undefined>;
  const collection = groups[entity] ?? groups[APP_KEYS[entity]];
  if (!collection) {
    return null;
  }
  let total = 0;
  let found = false;
  for (const instance of Object.values(collection)) {
    const values = (instance as Record<string, unknown> | undefined)?.[variable];
    if (values && typeof values === 'object' && !Array.isArray(values)) {
      const value = (values as Record<string, unknown>)[year];
      if (typeof value === 'number' && Number.isFinite(value)) {
        total += value;
        found = true;
      }
    }
  }
  return found ? total : null;
}

interface LineDefinition {
  id: string;
  label: string;
  /** +1 when more of it is more net income (a benefit), −1 when less (a tax). */
  sign: 1 | -1;
  sources: Array<{ entity: EntityPlural; variable: string }>;
}

/** The parts of net income a reform most often moves; with "Other", they sum to its change. */
const US_COMPONENTS: LineDefinition[] = [
  {
    id: 'federal_income_tax',
    label: 'Federal income tax',
    sign: -1,
    sources: [{ entity: 'tax_units', variable: 'income_tax' }],
  },
  {
    id: 'state_income_tax',
    label: 'State income tax',
    sign: -1,
    sources: [{ entity: 'tax_units', variable: 'state_income_tax' }],
  },
  {
    id: 'local_income_tax',
    label: 'Local income tax',
    sign: -1,
    sources: [{ entity: 'tax_units', variable: 'local_income_tax' }],
  },
  {
    id: 'payroll_tax',
    label: 'Payroll tax',
    sign: -1,
    sources: [
      { entity: 'tax_units', variable: 'employee_payroll_tax' },
      { entity: 'people', variable: 'self_employment_tax' },
    ],
  },
  {
    id: 'benefits',
    label: 'Benefits',
    sign: 1,
    sources: [{ entity: 'households', variable: 'household_benefits' }],
  },
];

/**
 * The UK's: net income is market income plus benefits, less taxes and
 * pension contributions. Council Tax is the gross bill, as household
 * taxes count it; Council Tax Reduction is one of the household's
 * benefits, so it counts once, under Benefits.
 */
const UK_COMPONENTS: LineDefinition[] = [
  {
    id: 'income_tax',
    label: 'Income Tax',
    sign: -1,
    sources: [{ entity: 'people', variable: 'income_tax' }],
  },
  {
    id: 'national_insurance',
    label: 'National Insurance',
    sign: -1,
    sources: [{ entity: 'people', variable: 'national_insurance' }],
  },
  {
    id: 'council_tax',
    label: 'Council Tax',
    sign: -1,
    sources: [{ entity: 'households', variable: 'council_tax' }],
  },
  {
    id: 'benefits',
    label: 'Benefits',
    sign: 1,
    sources: [{ entity: 'households', variable: 'household_benefits' }],
  },
];

/**
 * Credits and benefits within those parts, listed when a reform changes
 * them. Each is what the household receives: the Child Tax Credit is
 * `ctc_value`, the credit after the tax-liability and refundability
 * limits, not the gross `ctc` entitlement.
 */
const US_PROGRAMS: LineDefinition[] = (
  [
    ['ctc_value', 'Child Tax Credit', 'tax_units'],
    ['eitc', 'Earned Income Tax Credit', 'tax_units'],
    ['cdcc', 'Child and Dependent Care Credit', 'tax_units'],
    ['state_ctc', 'State child tax credit', 'tax_units'],
    ['state_eitc', 'State earned income tax credit', 'tax_units'],
    ['state_cdcc', 'State child care credit', 'tax_units'],
    ['aca_ptc', 'Premium Tax Credit', 'tax_units'],
    ['snap', 'SNAP', 'spm_units'],
    ['tanf', 'TANF', 'spm_units'],
    ['ssi', 'SSI', 'people'],
    ['wic', 'WIC', 'people'],
    ['medicaid', 'Medicaid', 'people'],
    ['chip', 'CHIP', 'people'],
  ] as const
).map(([variable, label, entity]) => benefitLine(variable, label, entity));

/**
 * The UK's benefits, each as the household receives it: Universal Credit
 * after the benefit cap. The benefit cap's own reduction is less net
 * income, so a larger one reads as a loss.
 */
const UK_PROGRAMS: LineDefinition[] = [
  ...(
    [
      ['universal_credit', 'Universal Credit', 'benunits'],
      ['child_benefit', 'Child Benefit', 'benunits'],
      ['pension_credit', 'Pension Credit', 'benunits'],
      ['housing_benefit', 'Housing Benefit', 'benunits'],
      ['child_tax_credit', 'Child Tax Credit', 'benunits'],
      ['working_tax_credit', 'Working Tax Credit', 'benunits'],
      ['income_support', 'Income Support', 'benunits'],
      ['esa_income', 'Income-based ESA', 'benunits'],
      ['jsa_income', 'Income-based JSA', 'benunits'],
      ['state_pension', 'State Pension', 'people'],
      ['pip', 'Personal Independence Payment', 'people'],
      ['dla', 'Disability Living Allowance', 'people'],
      ['attendance_allowance', 'Attendance Allowance', 'people'],
      ['carers_allowance', "Carer's Allowance", 'people'],
      ['scottish_child_payment', 'Scottish Child Payment', 'people'],
      ['tax_free_childcare', 'Tax-Free Childcare', 'people'],
      ['council_tax_reduction', 'Council Tax Reduction', 'households'],
      ['winter_fuel_allowance', 'Winter Fuel Payment', 'households'],
    ] as const
  ).map(([variable, label, entity]) => benefitLine(variable, label, entity)),
  {
    id: 'benefit_cap_reduction',
    label: 'Benefit cap reduction',
    sign: -1,
    sources: [{ entity: 'benunits', variable: 'benefit_cap_reduction' }],
  },
];

function benefitLine(variable: string, label: string, entity: EntityPlural): LineDefinition {
  return { id: variable, label, sign: 1, sources: [{ entity, variable }] };
}

/** Each country's parts of net income and programs: the countries v3 runs households for. */
const LINES: Partial<
  Record<CountryId, { components: LineDefinition[]; programs: LineDefinition[] }>
> = {
  us: { components: US_COMPONENTS, programs: US_PROGRAMS },
  uk: { components: UK_COMPONENTS, programs: UK_PROGRAMS },
};

/**
 * The rows a country's result lists (its `LINES` entry: parts of net
 * income and programs). A country without an entry has none, and is never
 * read as the US.
 */
function linesFor(countryId: string) {
  const lines = LINES[countryId as CountryId];
  if (!lines) {
    throw new Error(`Household results are not available for ${countryId}.`);
  }
  return lines;
}

/**
 * The variables a country's result rows read (its parts of net income and
 * programs); none for a country without rows.
 */
export function householdResultRowVariables(countryId: string): string[] {
  const lines = LINES[countryId as CountryId];
  if (!lines) {
    return [];
  }
  return [...lines.components, ...lines.programs].flatMap((line) =>
    line.sources.map((source) => source.variable)
  );
}

export interface HouseholdLineChange {
  id: string;
  label: string;
  /** The model variable the line reads, when it reads one: its description explains the line. */
  variable?: string;
  /** Null for "Other", which is only a difference. */
  baseline: number | null;
  reform: number | null;
  /** Reform less baseline. */
  change: number;
  /** What the change does to net income: a tax cut is a gain. */
  effect: number;
}

export interface FlagshipHouseholdImpact {
  netIncome: { baseline: number; reform: number; change: number };
  /** The changed parts of net income, with any remainder as "Other". */
  components: HouseholdLineChange[];
  /** The changed credits and benefits. */
  programs: HouseholdLineChange[];
}

function lineChange(
  definition: LineDefinition,
  baseline: HouseholdCalculationData,
  reform: HouseholdCalculationData,
  year: string
): HouseholdLineChange | null {
  let baselineTotal = 0;
  let reformTotal = 0;
  let found = false;
  for (const { entity, variable } of definition.sources) {
    const before = readHouseholdTotal(baseline, entity, variable, year);
    const after = readHouseholdTotal(reform, entity, variable, year);
    if (before !== null || after !== null) {
      found = true;
      baselineTotal += before ?? 0;
      reformTotal += after ?? 0;
    }
  }
  if (!found) {
    return null;
  }
  const change = reformTotal - baselineTotal;
  return {
    id: definition.id,
    label: definition.label,
    ...(definition.sources.length === 1 && { variable: definition.sources[0].variable }),
    baseline: baselineTotal,
    reform: reformTotal,
    change,
    effect: definition.sign * change,
  };
}

const changed = (line: HouseholdLineChange | null): line is HouseholdLineChange =>
  !!line && Math.abs(line.change) >= NEGLIGIBLE;

/**
 * What the reform changes for the household: net income, and the parts
 * that move it. A result without net income is a failed calculation, not
 * a household the reform leaves alone.
 */
export function compareHouseholds(
  baseline: HouseholdCalculationData,
  reform: HouseholdCalculationData,
  year: string,
  countryId: string
): FlagshipHouseholdImpact {
  const lines = linesFor(countryId);
  const before = readHouseholdTotal(baseline, 'households', 'household_net_income', year);
  const after = readHouseholdTotal(reform, 'households', 'household_net_income', year);
  if (before === null || after === null) {
    throw new Error(`The result has no net income for ${year}.`);
  }
  const netChange = after - before;
  const components = lines.components
    .map((definition) => lineChange(definition, baseline, reform, year))
    .filter(changed);
  const remainder = netChange - components.reduce((sum, line) => sum + line.effect, 0);
  if (Math.abs(remainder) >= NEGLIGIBLE) {
    components.push({
      id: 'other',
      label: 'Other',
      baseline: null,
      reform: null,
      change: remainder,
      effect: remainder,
    });
  }
  return {
    netIncome: { baseline: before, reform: after, change: netChange },
    components,
    programs: lines.programs
      .map((definition) => lineChange(definition, baseline, reform, year))
      .filter(changed),
  };
}

export interface FlagshipHouseholdRun extends FlagshipHouseholdImpact {
  householdId: string;
  /**
   * The calculated household under each policy, as the API returns it:
   * what the v2 household breakdowns read.
   */
  baseline: HouseholdCalculationData;
  reform: HouseholdCalculationData;
  /**
   * How each policy's calculation was made, as its response says: the
   * SPM settings and receipt, and the .py bundle. App v3 shows no SPM
   * methodology footnote; they are kept for the standalone household
   * report's Reproduce in Python, which pins each block to the .py bundle
   * that calculated it and reproduces its SPM settings.
   */
  provenance: { baseline: HouseholdCalculationProvenance; reform: HouseholdCalculationProvenance };
  /**
   * The API v2 household report (`/v2/reports`) and its run that this run
   * is, when it is one: what saving it stores, so a saved report shows
   * this run without calculating it again.
   */
  report?: { reportId: string; runId: string };
}

/** What one calculation response says about how it was made. */
export interface HouseholdCalculationProvenance {
  /** The .py bundle that calculated it; null when the response names none. */
  policyengineBundle: PolicyEngineBundle | null;
  /** The SPM settings the calculation used (US households only). */
  spmConfig?: SPMSelection;
  /** The SPM forecast and thresholds the calculation read (US households only). */
  spmProvenance?: SPMProvenance;
}

function provenanceOf(response: HouseholdCalculationResult): HouseholdCalculationProvenance {
  return {
    policyengineBundle: response.policyengine_bundle ?? null,
    ...(response.spm_config ? { spmConfig: response.spm_config } : {}),
    ...(response.spm_provenance ? { spmProvenance: response.spm_provenance } : {}),
  };
}

/**
 * The household API's timeout and network failures in plain words; any
 * other failure keeps the API's own message. The shared helpers' timeout
 * message names a time that is not their real limit, and a browser's
 * network failure reads only "Failed to fetch" or "Load failed".
 */
export function plainHouseholdError(error: unknown): Error {
  if (error instanceof TypeError) {
    return new Error('Could not reach PolicyEngine. Check your connection.', { cause: error });
  }
  if (error instanceof Error && /timed out/i.test(error.message)) {
    return new Error('The calculation took too long.', { cause: error });
  }
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * One policy's calculation, asked once more after the client's timeout:
 * the API keeps calculating and caches the result, so the second ask
 * usually returns it at once.
 */
async function calculateOnce(
  countryId: string,
  householdId: string,
  policyId: string
): Promise<HouseholdCalculationResult> {
  try {
    return await fetchHouseholdCalculationWithBundle(countryId, householdId, policyId);
  } catch (error) {
    if (error instanceof Error && /timed out/i.test(error.message)) {
      return fetchHouseholdCalculationWithBundle(countryId, householdId, policyId);
    }
    throw error;
  }
}

/** Creates the household and calculates it under each policy, at once, in its own country. */
async function calculateHousehold(
  payload: V1HouseholdCreateEnvelope,
  baselinePolicyId: string,
  reformPolicyId: string,
  onCreated?: (householdId: string) => void
) {
  try {
    const created = await createHousehold(payload);
    const householdId = String(created.result.household_id);
    onCreated?.(householdId);
    const countryId = payload.country_id;
    const [baseline, reform] = await Promise.all([
      calculateOnce(countryId, householdId, baselinePolicyId),
      baselinePolicyId === reformPolicyId
        ? null
        : calculateOnce(countryId, householdId, reformPolicyId),
    ]);
    return { householdId, baseline, reform: reform ?? baseline };
  } catch (error) {
    throw plainHouseholdError(error);
  }
}

/**
 * Creates the household, as the household builder sends it, and
 * calculates it under the baseline and the reform at once, in the
 * payload's own country. The API stores a new household on every call,
 * even for identical inputs, so each run gets its own household ID.
 */
export async function runFlagshipHouseholdPayload({
  year,
  payload,
  baselinePolicyId,
  reformPolicyId,
  onCreated,
}: {
  year: string;
  payload: V1HouseholdCreateEnvelope;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** Called once the API has stored the household, before it is calculated. */
  onCreated?: (householdId: string) => void;
}): Promise<FlagshipHouseholdRun> {
  const { householdId, baseline, reform } = await calculateHousehold(
    payload,
    baselinePolicyId,
    reformPolicyId,
    onCreated
  );
  return {
    householdId,
    baseline: baseline.result,
    reform: reform.result,
    provenance: { baseline: provenanceOf(baseline), reform: provenanceOf(reform) },
    ...compareHouseholds(baseline.result, reform.result, year, payload.country_id),
  };
}
