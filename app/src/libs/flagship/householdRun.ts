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

interface Source {
  entity: EntityPlural;
  variable: string;
}

/** One policy's result for the year: a variable's total; null when the result does not carry it. */
type ReadTotal = (source: Source) => number | null;

interface LineDefinition {
  id: string;
  label: string;
  /** +1 when more of it is more net income (a benefit), −1 when less (a tax). */
  sign: 1 | -1;
  sources: Source[];
}

/** A credit or benefit with a row of its own, in a part of net income. */
interface ProgramDefinition extends LineDefinition {
  /** What net income counts of it, where that is not the whole amount. */
  countedAmount?: (amount: number, read: ReadTotal) => number;
  /** What its part's total has of it, where that is not what net income counts. */
  amountInPart?: (counted: number, read: ReadTotal) => number;
  /** Whether a policy takes it out of net income, though the model still calculates it. */
  isRemoved?: (read: ReadTotal, readOtherPolicy: ReadTotal) => boolean;
  /** What those three read besides its own amount. */
  reads?: Source[];
}

/** A part of net income, with the credits or benefits in it that have a row of their own. */
interface PartDefinition extends LineDefinition {
  programs?: ProgramDefinition[];
  /** The name of the rest of it, for a household that has any of its programs. */
  restLabel?: string;
}

function programLine(variable: string, label: string, entity: EntityPlural): ProgramDefinition {
  return { id: variable, label, sign: 1, sources: [{ entity, variable }] };
}

const BENEFITS: Source = { entity: 'households', variable: 'household_benefits' };

/**
 * Health coverage, which US net income leaves out unless a policy sets it
 * to count (`gov.simulation.include_health_benefits_in_net_income`): the
 * total it then counts is above zero.
 */
const HEALTH_BENEFITS: Source = { entity: 'households', variable: 'household_health_benefits' };

const countedHealthAmount = (amount: number, read: ReadTotal) =>
  read(HEALTH_BENEFITS) ? amount : 0;

function healthProgramLine(variable: string, label: string): ProgramDefinition {
  return {
    ...programLine(variable, label, 'people'),
    countedAmount: countedHealthAmount,
    reads: [HEALTH_BENEFITS],
  };
}

const FEDERAL_INCOME_TAX: Source = { entity: 'tax_units', variable: 'income_tax' };
/** The federal income tax as the model calculates it, then the credits that lower it. */
const CALCULATED_FEDERAL_INCOME_TAX: Source[] = [
  { entity: 'tax_units', variable: 'income_tax_before_credits' },
  { entity: 'tax_units', variable: 'income_tax_capped_non_refundable_credits' },
  { entity: 'tax_units', variable: 'income_tax_refundable_credits' },
];

/**
 * Whether a policy abolishes the federal income tax. The model then sets
 * the tax to zero but still calculates it and its credits. A tax of zero
 * alone doesn't tell: a household's credits can be exactly its tax.
 */
function federalIncomeTaxIsAbolished(read: ReadTotal): boolean {
  const [beforeCredits, nonRefundable, refundable] = CALCULATED_FEDERAL_INCOME_TAX.map(read);
  if (beforeCredits === null || nonRefundable === null || refundable === null) {
    return false;
  }
  return (
    read(FEDERAL_INCOME_TAX) === 0 &&
    Math.abs(beforeCredits - nonRefundable - refundable) >= NEGLIGIBLE
  );
}

function federalCreditLine(variable: string, label: string): ProgramDefinition {
  return {
    ...programLine(variable, label, 'tax_units'),
    isRemoved: federalIncomeTaxIsAbolished,
    reads: CALCULATED_FEDERAL_INCOME_TAX,
  };
}

/**
 * The Premium Tax Credit as net income counts it: the credit the household
 * uses. The model versions without this variable have the credit in the
 * health coverage instead, so in the benefits, once a policy counts that.
 */
const COUNTED_PREMIUM_TAX_CREDIT: Source = {
  entity: 'tax_units',
  variable: 'premium_tax_credit_in_force',
};

const PREMIUM_TAX_CREDIT: ProgramDefinition = {
  ...programLine('aca_ptc', 'Premium Tax Credit', 'tax_units'),
  countedAmount: (available, read) =>
    read(COUNTED_PREMIUM_TAX_CREDIT) ?? countedHealthAmount(available, read),
  amountInPart: (counted, read) => (read(COUNTED_PREMIUM_TAX_CREDIT) === null ? counted : 0),
  isRemoved: (read) =>
    read(COUNTED_PREMIUM_TAX_CREDIT) !== null && federalIncomeTaxIsAbolished(read),
  reads: [COUNTED_PREMIUM_TAX_CREDIT, HEALTH_BENEFITS, ...CALCULATED_FEDERAL_INCOME_TAX],
};

/**
 * The parts of US net income a reform most often moves, in the order the
 * table lists them, each with its credits or benefits. Each program is what
 * the household receives: the Child Tax Credit is `ctc_value`, the credit
 * after the tax-liability and refundability limits, not the gross `ctc`
 * entitlement.
 */
const US_PARTS: PartDefinition[] = [
  {
    id: 'federal_income_tax',
    label: 'Federal income tax',
    sign: -1,
    sources: [FEDERAL_INCOME_TAX],
    restLabel: 'Federal income tax before credits',
    programs: [
      federalCreditLine('ctc_value', 'Child Tax Credit'),
      federalCreditLine('eitc', 'Earned Income Tax Credit'),
      federalCreditLine('cdcc', 'Child and Dependent Care Credit'),
    ],
  },
  {
    id: 'state_income_tax',
    label: 'State income tax',
    sign: -1,
    sources: [{ entity: 'tax_units', variable: 'state_income_tax' }],
    restLabel: 'State income tax before credits',
    programs: [
      programLine('state_ctc', 'State child tax credit', 'tax_units'),
      programLine('state_eitc', 'State earned income tax credit', 'tax_units'),
      programLine('state_cdcc', 'State child care credit', 'tax_units'),
    ],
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
    sources: [BENEFITS],
    restLabel: 'Other benefits',
    programs: [
      PREMIUM_TAX_CREDIT,
      programLine('snap', 'SNAP', 'spm_units'),
      programLine('tanf', 'TANF', 'spm_units'),
      programLine('ssi', 'SSI', 'people'),
      programLine('wic', 'WIC', 'people'),
      healthProgramLine('medicaid', 'Medicaid'),
      healthProgramLine('chip', 'CHIP'),
    ],
  },
];

/** The UK benefits with a row of their own. */
const UK_BENEFITS: ProgramDefinition[] = [
  programLine('universal_credit', 'Universal Credit', 'benunits'),
  programLine('child_benefit', 'Child Benefit', 'benunits'),
  programLine('pension_credit', 'Pension Credit', 'benunits'),
  programLine('housing_benefit', 'Housing Benefit', 'benunits'),
  programLine('child_tax_credit', 'Child Tax Credit', 'benunits'),
  programLine('working_tax_credit', 'Working Tax Credit', 'benunits'),
  programLine('income_support', 'Income Support', 'benunits'),
  programLine('esa_income', 'Income-based ESA', 'benunits'),
  programLine('jsa_income', 'Income-based JSA', 'benunits'),
  programLine('state_pension', 'State Pension', 'people'),
  programLine('pip', 'Personal Independence Payment', 'people'),
  programLine('dla', 'Disability Living Allowance', 'people'),
  programLine('attendance_allowance', 'Attendance Allowance', 'people'),
  programLine('carers_allowance', "Carer's Allowance", 'people'),
  programLine('scottish_child_payment', 'Scottish Child Payment', 'people'),
  programLine('tax_free_childcare', 'Tax-Free Childcare', 'people'),
  {
    ...programLine('council_tax_reduction', 'Council Tax Reduction', 'households'),
    isRemoved: councilTaxReductionIsRemoved,
  },
  programLine('winter_fuel_allowance', 'Winter Fuel Payment', 'households'),
];

/**
 * Whether a policy takes Council Tax Reduction out of the benefits, as
 * abolishing council tax does, while the model still calculates it: the
 * benefits without a row then fall by exactly the reduction.
 */
function councilTaxReductionIsRemoved(read: ReadTotal, readOtherPolicy: ReadTotal): boolean {
  const reduction = read({ entity: 'households', variable: 'council_tax_reduction' }) ?? 0;
  const otherBenefits = (readPolicy: ReadTotal) =>
    UK_BENEFITS.flatMap((line) => line.sources).reduce(
      (rest, source) => rest - (readPolicy(source) ?? 0),
      readPolicy(BENEFITS) ?? 0
    );
  return (
    reduction >= NEGLIGIBLE &&
    Math.abs(otherBenefits(readOtherPolicy) - otherBenefits(read) - reduction) < NEGLIGIBLE
  );
}

/**
 * The UK's: net income is market income plus benefits, less taxes and
 * pension contributions. Council Tax is the gross bill, as household
 * taxes count it; Council Tax Reduction is one of the household's
 * benefits. Universal Credit and Housing Benefit are the amounts after the
 * benefit cap, so the cap needs no row of its own.
 */
const UK_PARTS: PartDefinition[] = [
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
    sources: [BENEFITS],
    restLabel: 'Other benefits',
    programs: UK_BENEFITS,
  },
];

/** Each country's parts of net income: the countries v3 runs households for. */
const PARTS: Partial<Record<CountryId, PartDefinition[]>> = { us: US_PARTS, uk: UK_PARTS };

/**
 * The parts of net income a country's result lists. A country without them
 * has no household results, and is never read as the US.
 */
function partsFor(countryId: string): PartDefinition[] {
  const parts = PARTS[countryId as CountryId];
  if (!parts) {
    throw new Error(`Household results are not available for ${countryId}.`);
  }
  return parts;
}

/**
 * The variables a country's result rows read; none for a country without
 * rows.
 */
export function householdResultRowVariables(countryId: string): string[] {
  return (PARTS[countryId as CountryId] ?? [])
    .flatMap((part) => [
      ...part.sources,
      ...(part.programs ?? []).flatMap((line) => [...line.sources, ...(line.reads ?? [])]),
    ])
    .map((source) => source.variable);
}

/** One tax, credit or benefit that a reform changes for a household. */
export interface HouseholdLineChange {
  id: string;
  label: string;
  /** The model variable the line reads, when it reads one: its description explains the line. */
  variable?: string;
  /** Null for "Other", which is only a difference. */
  baseline: number | null;
  reform: number | null;
  /** What the change does to net income: a tax cut is a gain. */
  effect: number;
}

export interface FlagshipHouseholdImpact {
  netIncome: { baseline: number; reform: number; change: number };
  /**
   * What the reform changes, each once: a tax without the credits in it, the
   * credits, the benefits, then any remainder as "Other". The effects sum
   * to net income's change.
   */
  changes: HouseholdLineChange[];
}

/** A line under one policy. */
interface PolicyAmounts {
  amount: number;
  /** What net income counts of it. */
  counted: number;
  /** What its part's total has of it. */
  inPart: number;
}

type LineAmounts = Record<'baseline' | 'reform', PolicyAmounts>;

function amountsUnder(
  line: ProgramDefinition,
  read: ReadTotal,
  readOtherPolicy: ReadTotal
): PolicyAmounts {
  if (line.isRemoved?.(read, readOtherPolicy)) {
    return { amount: 0, counted: 0, inPart: 0 };
  }
  const amount = line.sources.reduce((sum, source) => sum + (read(source) ?? 0), 0);
  const counted = line.countedAmount?.(amount, read) ?? amount;
  return { amount, counted, inPart: line.amountInPart?.(counted, read) ?? counted };
}

/** A line's amounts under both policies; null when neither result carries them. */
function readLine(
  line: ProgramDefinition,
  baseline: ReadTotal,
  reform: ReadTotal
): LineAmounts | null {
  const carried = [baseline, reform].some((read) =>
    line.sources.some((source) => read(source) !== null)
  );
  return carried
    ? {
        baseline: amountsUnder(line, baseline, reform),
        reform: amountsUnder(line, reform, baseline),
      }
    : null;
}

/** A line's row, if the reform changes its amount or what net income counts of it. */
function changedLine(
  line: LineDefinition,
  { baseline, reform }: LineAmounts
): HouseholdLineChange[] {
  const countedChange = reform.counted - baseline.counted;
  if (Math.max(Math.abs(reform.amount - baseline.amount), Math.abs(countedChange)) < NEGLIGIBLE) {
    return [];
  }
  return [
    {
      id: line.id,
      label: line.label,
      ...(line.sources.length === 1 && { variable: line.sources[0].variable }),
      baseline: baseline.amount,
      reform: reform.amount,
      effect: line.sign * countedChange,
    },
  ];
}

/**
 * A part's changed rows, each amount once: its programs, and the rest of it
 * without them. A tax is net of its credits, so its rest is the tax before
 * them; a total of benefits has its benefits taken off. The rest of a tax
 * leads its credits; the rest of the benefits follows them.
 */
function changedRows(
  part: PartDefinition,
  baseline: ReadTotal,
  reform: ReadTotal
): HouseholdLineChange[] {
  const programs = (part.programs ?? []).flatMap((line) => {
    const amounts = readLine(line, baseline, reform);
    return amounts ? [{ line, amounts }] : [];
  });
  const programRows = programs.flatMap(({ line, amounts }) => changedLine(line, amounts));
  const whole = readLine(part, baseline, reform);
  if (!whole) {
    return programRows;
  }
  const restUnder = (policy: keyof LineAmounts): PolicyAmounts => {
    const inPart = programs.reduce((sum, { amounts }) => sum + amounts[policy].inPart, 0);
    const amount = whole[policy].amount - part.sign * inPart;
    return { amount, counted: amount, inPart: amount };
  };
  const hasPrograms = programs.some(({ amounts }) =>
    [amounts.baseline, amounts.reform].some(({ inPart }) => Math.abs(inPart) >= NEGLIGIBLE)
  );
  const rest = changedLine(
    // The model describes the whole part, not the rest of it.
    hasPrograms ? { ...part, label: part.restLabel ?? part.label, sources: [] } : part,
    { baseline: restUnder('baseline'), reform: restUnder('reform') }
  );
  return part.sign < 0 ? [...rest, ...programRows] : [...programRows, ...rest];
}

/**
 * What the reform changes for the household: net income, and the taxes,
 * credits and benefits that move it. A result without net income is a failed
 * calculation, not a household the reform leaves alone.
 */
export function compareHouseholds(
  baseline: HouseholdCalculationData,
  reform: HouseholdCalculationData,
  year: string,
  countryId: string
): FlagshipHouseholdImpact {
  const parts = partsFor(countryId);
  const readerOf =
    (result: HouseholdCalculationData): ReadTotal =>
    ({ entity, variable }) =>
      readHouseholdTotal(result, entity, variable, year);
  const readBaseline = readerOf(baseline);
  const readReform = readerOf(reform);
  const netIncome: Source = { entity: 'households', variable: 'household_net_income' };
  const before = readBaseline(netIncome);
  const after = readReform(netIncome);
  if (before === null || after === null) {
    throw new Error(`The result has no net income for ${year}.`);
  }
  const netChange = after - before;
  const changes = parts.flatMap((part) => changedRows(part, readBaseline, readReform));
  const remainder = netChange - changes.reduce((sum, line) => sum + line.effect, 0);
  if (Math.abs(remainder) >= NEGLIGIBLE) {
    changes.push({ id: 'other', label: 'Other', baseline: null, reform: null, effect: remainder });
  }
  return { netIncome: { baseline: before, reform: after, change: netChange }, changes };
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
   * methodology footnote; they are kept for reproducing the calculation
   * in Python, which pins each block to the .py bundle that calculated it
   * and reproduces its SPM settings.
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
