import type { BillChange } from '@/api/billFeed';
import { FOREVER } from '@/constants';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';

export const CTC_MAX_PATH = 'gov.irs.credits.ctc.refundable.individual_max';
export const EITC_MAX_PATH = 'gov.irs.credits.eitc.max[0]';
export const RATE_PATH = 'gov.irs.income.bracket.rates.1';
export const SWITCH_PATH = 'gov.contrib.ubi_center.flat_tax.in_effect';
export const FORMULA_PATH = 'gov.states.md.tax.income.credits.ctc.amount';
export const UNLABELLED_PATH = 'gov.hmrc.income_tax.allowances.personal_allowance.amount';
/** In the metadata, under labelled parents, but with no label of its own. */
export const NO_OWN_LABEL_PATH = 'gov.irs.credits.ctc.refundable.phase_in.rate';
/** A list of variables: the benefits a household counts. */
export const LIST_PATH = 'gov.household.household_benefits';
export const UK_ALLOWANCE_PATH = 'gov.dwp.universal_credit.elements.child.amount';

/**
 * US parameters as the model's metadata gives them: labels down each
 * path, descriptions, units, and current law by date.
 */
export const US_PARAMETERS: ParameterMetadataCollection = {
  'gov.irs': { label: 'IRS', type: 'parameterNode', parameter: 'gov.irs' },
  'gov.irs.credits': { label: 'Credits', type: 'parameterNode', parameter: 'gov.irs.credits' },
  'gov.irs.credits.ctc': {
    label: 'Child Tax Credit',
    type: 'parameterNode',
    parameter: 'gov.irs.credits.ctc',
  },
  'gov.irs.credits.ctc.refundable': {
    label: 'Refundability',
    type: 'parameterNode',
    parameter: 'gov.irs.credits.ctc.refundable',
  },
  [CTC_MAX_PATH]: {
    label: 'Maximum refundable amount',
    type: 'parameter',
    parameter: CTC_MAX_PATH,
    description: 'Maximum refundable portion of the Child Tax Credit, per child.',
    unit: 'currency-USD',
    // Current law rises in 2030, so a later change reads against the later law.
    values: { '2024-01-01': 1700, '2030-01-01': 1800 },
  },
  'gov.irs.credits.eitc': {
    label: 'Earned Income Tax Credit',
    type: 'parameterNode',
    parameter: 'gov.irs.credits.eitc',
  },
  [EITC_MAX_PATH]: {
    label: 'Maximum EITC for 0 children',
    type: 'parameter',
    parameter: EITC_MAX_PATH,
    unit: 'currency-USD',
    values: { '2024-01-01': 632 },
  },
  'gov.irs.income': { label: 'Income', type: 'parameterNode', parameter: 'gov.irs.income' },
  [RATE_PATH]: {
    label: 'Bracket 1 rate',
    type: 'parameter',
    parameter: RATE_PATH,
    unit: '/1',
    values: { '2024-01-01': 0.1 },
  },
  [SWITCH_PATH]: {
    label: 'Flat tax in effect',
    type: 'parameter',
    parameter: SWITCH_PATH,
    unit: 'bool',
    values: { '2020-01-01': false },
  },
  [FORMULA_PATH]: {
    label: 'Maryland Child Tax Credit amount',
    type: 'parameter',
    parameter: FORMULA_PATH,
    unit: 'currency-USD',
    // From 2027 the law leaves the amount to a formula.
    values: { '2024-01-01': 500, '2027-01-01': null },
  },
  [NO_OWN_LABEL_PATH]: {
    label: '',
    type: 'parameter',
    parameter: NO_OWN_LABEL_PATH,
    unit: '/1',
    values: { '2024-01-01': 0.15 },
  },
  [LIST_PATH]: {
    label: 'Benefits',
    type: 'parameter',
    parameter: LIST_PATH,
    unit: 'list',
    values: { '2020-01-01': ['snap'] },
  },
};

/** A UK amount current law raises when the tax year starts on 6 April. */
export const UK_PARAMETERS: ParameterMetadataCollection = {
  [UK_ALLOWANCE_PATH]: {
    label: 'Child element',
    type: 'parameter',
    parameter: UK_ALLOWANCE_PATH,
    unit: 'currency-GBP',
    values: { '2025-04-06': 300, '2026-04-06': 320 },
  },
};

/** A value set from `startDate` with no end date. */
export function fromDate(startDate: string, value: ValueInterval['value']): ValueInterval {
  return { startDate, endDate: FOREVER, value };
}

/** A parameter a policy sets, with its dated values. */
export function policyParameter(name: string, ...values: ValueInterval[]): Parameter {
  return { name, values };
}

/** The CTC's refundable maximum set to $2,000 from 2026, then $2,500 from 2030. */
export const CTC_SCHEDULE: Parameter = policyParameter(
  CTC_MAX_PATH,
  { startDate: '2026-01-01', endDate: '2029-12-31', value: 2000 },
  fromDate('2030-01-01', 2500)
);

/** A UK capital limit the live metadata gives the unit "GBP", from the tax year's start. */
export const UK_PROVISION: RunReportProvision = {
  path: 'gov.dwp.ESA.income.capital.limit',
  breadcrumb: 'DWP → ESA → Income → Capital → Income-related ESA capital limit',
  unit: 'GBP',
  baselineValue: 16000,
  value: 15000,
  intervals: [fromDate('2026-04-06', 15000)],
};

/** A UK allowance changed for two calendar years, which read as tax years. */
export const UK_YEAR_START_PROVISION: RunReportProvision = {
  path: 'gov.dwp.universal_credit.standard_allowance.amount.SINGLE_OLD',
  breadcrumb: 'DWP → Universal Credit → Standard allowance → Single, 25 or over',
  unit: 'currency-GBP',
  baselineValue: 434.6716,
  value: 424.9,
  intervals: [{ startDate: '2027-01-01', endDate: '2028-12-31', value: 424.9 }],
};

export const US_PROVISION: RunReportProvision = {
  path: 'gov.irs.credits.ctc.amount.base[0].amount',
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2500,
  intervals: [fromDate('2026-01-01', 2500)],
};

/**
 * An enacted bill's provision, as billReportProvisions gives it: the
 * tracker recorded the law before it, $2,000, by date. With a prior-law
 * baseline the table reads only this, not the metadata's current law.
 */
export const ENACTED_PROVISION: RunReportProvision = {
  path: CTC_MAX_PATH,
  breadcrumb: 'IRS → Credits → Child Tax Credit → Refundability → Maximum refundable amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2200,
  intervals: [fromDate('2026-01-01', 2200)],
  baselineIntervals: [fromDate('2026-01-01', 2000)],
};

/**
 * An enacted bill the tracker recorded no law before: billReportProvisions
 * falls back to today's law, which is the bill's own value, $2,200.
 */
export const ENACTED_NO_PRIOR_LAW_PROVISION: RunReportProvision = {
  path: CTC_MAX_PATH,
  breadcrumb: ENACTED_PROVISION.breadcrumb,
  unit: 'currency-USD',
  baselineValue: 2200,
  value: 2200,
  intervals: [fromDate('2026-01-01', 2200)],
};

/**
 * The same, with a value for each year: the provision's value is the
 * earliest, 2025's, as provisionsFromReformParams gives it, and today's
 * law in its run year, 2026, is the bill's 2026 value.
 */
export const ENACTED_DATED_NO_PRIOR_LAW_PROVISION: RunReportProvision = {
  path: CTC_MAX_PATH,
  breadcrumb: ENACTED_PROVISION.breadcrumb,
  unit: 'currency-USD',
  baselineValue: 2300,
  value: 2200,
  intervals: [
    { startDate: '2025-01-01', endDate: '2025-12-31', value: 2200 },
    fromDate('2026-01-01', 2300),
  ],
};

/**
 * An enacted bill with a 2025 value, whose law before it the tracker
 * recorded from 2026 only: 2025 reads the run year's recorded law.
 */
export const ENACTED_EARLIER_VALUE_PROVISION: RunReportProvision = {
  path: CTC_MAX_PATH,
  breadcrumb: ENACTED_PROVISION.breadcrumb,
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2100,
  intervals: [
    { startDate: '2025-01-01', endDate: '2025-12-31', value: 2100 },
    fromDate('2026-01-01', 2200),
  ],
  baselineIntervals: [fromDate('2026-01-01', 2000)],
};

/** The CTC base schedule's age limit for its second bracket, which the metadata lacks. */
export const CTC_AGE_LIMIT_PROVISION: RunReportProvision = {
  path: 'gov.irs.credits.ctc.amount.base[1].threshold',
  breadcrumb: 'IRS → Credits → Child tax credit base amount → Bracket 2 → Threshold',
  unit: 'year',
  baselineValue: 17,
  value: 18,
  intervals: [fromDate('2026-01-01', 18)],
};

/** An enacted bill changing mid-year, with the law before it recorded by the same dates. */
export const ENACTED_MID_YEAR_PROVISION: RunReportProvision = {
  path: CTC_MAX_PATH,
  breadcrumb: ENACTED_PROVISION.breadcrumb,
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2200,
  intervals: [
    { startDate: '2026-01-01', endDate: '2026-06-30', value: 2200 },
    fromDate('2026-07-01', 2400),
  ],
  baselineIntervals: [
    { startDate: '2026-01-01', endDate: '2026-06-30', value: 2000 },
    fromDate('2026-07-01', 2100),
  ],
};

/** An enacted bill's list of variables, with no law before it recorded. */
export const ENACTED_LIST_PROVISION: RunReportProvision = {
  path: LIST_PATH,
  breadcrumb: 'Household → Benefits',
  unit: 'list',
  baselineValue: ['snap', 'ssi'],
  value: ['snap', 'ssi'],
  intervals: [fromDate('2026-01-01', ['snap', 'ssi'])],
};

export const SNAP_LIST_PATH = 'gov.usda.snap.categorical_eligibility';
export const ITEMIZING_LIST_PATH = 'gov.irs.deductions.deductions_if_itemizing';
export const STATUS_LIST_PATH = 'gov.hhs.medicaid.eligibility.undocumented_immigrant';
export const UK_LIST_PATH = 'gov.hmrc.income_tax.income_tax_additions';

/** Current law's lists of names: SNAP's, one that loses a name after 2028, and one of an enum's values. */
export const LIST_PARAMETERS: ParameterMetadataCollection = {
  [SNAP_LIST_PATH]: {
    label: 'SNAP categorical eligibility programs',
    type: 'parameter',
    parameter: SNAP_LIST_PATH,
    unit: null,
    values: { '2009-01-01': ['ssi', 'is_tanf_non_cash_eligible', 'tanf'] },
  },
  [ITEMIZING_LIST_PATH]: {
    label: 'Taxable income deductions if itemizing',
    type: 'parameter',
    parameter: ITEMIZING_LIST_PATH,
    unit: 'list',
    values: {
      '2025-01-01': ['itemized', 'wagering_losses_deduction', 'tip_income_deduction'],
      '2029-01-01': ['itemized', 'wagering_losses_deduction'],
    },
  },
  [STATUS_LIST_PATH]: {
    label: 'Undocumented immigration statuses',
    type: 'parameter',
    parameter: STATUS_LIST_PATH,
    unit: 'list',
    values: { '2020-01-01': ['UNDOCUMENTED', 'DACA'] },
  },
};

/** A UK list that gains a name when the tax year starts on 6 April. */
export const UK_LIST_PARAMETERS: ParameterMetadataCollection = {
  [UK_LIST_PATH]: {
    label: 'Income tax additions',
    type: 'parameter',
    parameter: UK_LIST_PATH,
    unit: null,
    values: {
      '2020-04-06': ['basic_rate_tax', 'higher_rate_tax'],
      '2026-04-06': ['basic_rate_tax', 'higher_rate_tax', 'savings_tax'],
    },
  },
};

/** The variables the lists name, and one whose enum holds the immigration statuses. */
export const LIST_VARIABLES = {
  snap: { label: 'SNAP allotment' },
  ssi: { label: 'SSI' },
  is_tanf_non_cash_eligible: { label: 'Eligibility for TANF non-cash benefit' },
  tanf: { label: 'TANF' },
  itemized: { label: 'Itemized deductions' },
  wagering_losses_deduction: { label: 'Wagering losses deduction' },
  tip_income_deduction: { label: 'Tip income deduction' },
  immigration_status: {
    label: 'Immigration status',
    possibleValues: [
      { value: 'UNDOCUMENTED', label: 'Undocumented' },
      { value: 'DACA', label: 'Deferred Action for Childhood Arrivals' },
    ],
  },
  basic_rate_tax: { label: 'Basic rate tax' },
  higher_rate_tax: { label: 'Higher rate tax' },
  savings_tax: { label: 'Savings tax' },
};

/** A bill already in law that added the tip income deduction, with the law before it recorded. */
export const ENACTED_LIST_PRIOR_LAW_PROVISION: RunReportProvision = {
  path: ITEMIZING_LIST_PATH,
  breadcrumb: 'IRS → Deductions → Taxable income deductions if itemizing',
  unit: 'list',
  baselineValue: ['itemized', 'wagering_losses_deduction'],
  value: ['itemized', 'wagering_losses_deduction', 'tip_income_deduction'],
  intervals: [
    {
      startDate: '2025-01-01',
      endDate: '2028-12-31',
      value: ['itemized', 'wagering_losses_deduction', 'tip_income_deduction'],
    },
  ],
  baselineIntervals: [
    {
      startDate: '2025-01-01',
      endDate: '2028-12-31',
      value: ['itemized', 'wagering_losses_deduction'],
    },
  ],
};

/** The same bill with no end date, where the law recorded before it gains a name in 2028. */
export const ENACTED_LIST_CHANGING_LAW_PROVISION: RunReportProvision = {
  ...ENACTED_LIST_PRIOR_LAW_PROVISION,
  baselineValue: ['itemized'],
  intervals: [
    fromDate('2025-01-01', ['itemized', 'wagering_losses_deduction', 'tip_income_deduction']),
  ],
  baselineIntervals: [
    { startDate: '2025-01-01', endDate: '2027-12-31', value: ['itemized'] },
    fromDate('2028-01-01', ['itemized', 'wagering_losses_deduction']),
  ],
};

/** A household report's baseline and reform, each setting the EITC maximum. */
export const EITC_BASELINE = policyParameter(EITC_MAX_PATH, fromDate('2026-01-01', 1000));
export const EITC_REFORM = policyParameter(EITC_MAX_PATH, fromDate('2026-01-01', 2000));

/** The policies a household report loaded, by ID. */
export const REPORT_POLICIES = [
  { id: 'baseline', parameters: [EITC_BASELINE] },
  { id: 'reform', parameters: [CTC_SCHEDULE] },
];

/**
 * An enacted bill with a value for each year: today's law is the bill's,
 * and the tracker recorded the law before it by the same dates.
 */
export const ENACTED_DATED_PROVISION: RunReportProvision = {
  path: CTC_MAX_PATH,
  breadcrumb: 'IRS → Credits → Child Tax Credit → Refundability → Maximum refundable amount',
  unit: 'currency-USD',
  // The law before the bill in its run year, 2026.
  baselineValue: 1000,
  value: 2300,
  intervals: [
    { startDate: '2025-01-01', endDate: '2025-12-31', value: 2200 },
    fromDate('2026-01-01', 2300),
  ],
  baselineIntervals: [
    { startDate: '2025-01-01', endDate: '2025-12-31', value: 2000 },
    fromDate('2026-01-01', 1000),
  ],
};

/** A state credit the metadata lacks, named only by the tracker's breadcrumb. */
export const RECORDED_ONLY_PROVISION: RunReportProvision = {
  path: 'gov.contrib.states.xx.family_credit.max',
  breadcrumb: 'State credits → Family credit → Maximum credit',
  unit: 'currency-USD',
  baselineValue: 400,
  value: 500,
  intervals: [fromDate('2026-01-01', 500)],
};

/** The tracker's write-up of a bill's change, naming the parameter it sets. */
export const TRACKER_CHANGE: BillChange = {
  label: 'Refundable Child Tax Credit',
  before: '$1,700',
  after: '$2,200',
  explanation: 'Raises the refundable portion of the credit.',
  section: 'Section 2',
  parameter: CTC_MAX_PATH,
};
