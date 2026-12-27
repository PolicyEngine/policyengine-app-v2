import type { ParameterDependencyMap } from '@/libs/flagship/parameterDependencies';

/** Reform paths used across the dependency-map tests. */
export const CTC_BASE_AMOUNT_PATH = 'gov.irs.credits.ctc.amount.base[0].amount';
export const CTC_SECOND_BRACKET_PATH = 'gov.irs.credits.ctc.amount.base[1].amount';
export const CTC_AMOUNT_FOLDER_PATH = 'gov.irs.credits.ctc.amount';
export const CTC_FULLY_REFUNDABLE_PATH = 'gov.irs.credits.ctc.refundable.fully_refundable';
export const EITC_MAX_PATH = 'gov.irs.credits.eitc.max[0].amount';
export const SALT_CAP_PATH = 'gov.irs.deductions.itemized.salt_and_real_estate.cap';
export const CA_EITC_PATH = 'gov.states.ca.tax.income.credits.earned_income.phase_in.rate[0].rate';
export const SNAP_STANDARD_DEDUCTION_PATH = 'gov.usda.snap.income.deductions.standard';
export const SNAP_MAX_ALLOTMENT_PATH = 'gov.usda.snap.max_allotment.main.CONTIGUOUS_US.4';
export const UNTRACED_BRACKET_PATH = 'gov.irs.income.bracket.rates[3].rate';
export const STANDARD_DEDUCTION_PATH = 'gov.irs.deductions.standard';

/** UK parameters whose formulas take them from the tax-benefit system, not from their own argument. */
export const UK_PARAMETERS_READ_THROUGH_THE_SYSTEM = [
  'gov.dwp.LHA.freeze',
  'gov.dwp.housing_benefit.means_test.income_disregard.specified_or_temporary_accommodation.single.older',
  'gov.boe.base_rate',
];

/**
 * The amounts of Universal Credit's health element, which the UK model calculates while a
 * simulation is being built: the general one, and the two that replace it from 2026.
 */
export const UK_UC_HEALTH_ELEMENT_PATHS = [
  'gov.dwp.universal_credit.elements.disabled.amount',
  'gov.dwp.universal_credit.rebalancing.protected_health_element',
  'gov.dwp.universal_credit.rebalancing.new_claimant_health_element',
];

/** Points thresholds of the UK's two disability benefits, which formulas skip for a supplied award. */
export const UK_DISABILITY_THRESHOLD_PATHS = [
  'gov.dwp.pip.daily_living.points_thresholds.standard',
  'gov.dwp.pip.mobility.points_thresholds.enhanced',
  'gov.social_security_scotland.adult_disability_payment.daily_living.points_thresholds.standard',
  'gov.social_security_scotland.adult_disability_payment.mobility.points_thresholds.enhanced',
];

/** The switch that abolishes one UK variable: every variable has one, and the map lists none. */
export const UK_ABOLITION_SWITCH_PATH = 'gov.abolitions.child_benefit';

/** The three scales that hold the UK's National Insurance rates and thresholds. */
export const UK_NATIONAL_INSURANCE_SCALE_PATHS = [
  'gov.hmrc.national_insurance.class_1.employee_scale',
  'gov.hmrc.national_insurance.class_1.employer_scale',
  'gov.hmrc.national_insurance.class_4.contribution_scale',
];

/**
 * The paths that named those rates and thresholds one by one before the
 * scales. They are written as segments so that searching the tests for an old
 * path finds only the places that still use one.
 */
export const OLD_UK_NATIONAL_INSURANCE_PATHS = [
  ['class_1', 'rates', 'employee', 'main'],
  ['class_1', 'rates', 'employee', 'additional'],
  ['class_1', 'thresholds', 'primary_threshold'],
  ['class_1', 'thresholds', 'upper_earnings_limit'],
  ['class_1', 'rates', 'employer'],
  ['class_1', 'thresholds', 'secondary_threshold'],
  ['class_4', 'rates', 'main'],
  ['class_4', 'rates', 'additional'],
  ['class_4', 'thresholds', 'lower_profits_limit'],
  ['class_4', 'thresholds', 'upper_profits_limit'],
].map((segments) => ['gov.hmrc.national_insurance', ...segments].join('.'));

/**
 * A hand-sized slice of the traced map: the CTC maximum chain down to
 * income tax, the EITC maximum echoing into the refundable CTC three hops
 * later, one SNAP deduction, and the SALT cap feeding taxable income.
 */
export const mockParameterDependencyMap: ParameterDependencyMap = {
  generatedAt: '2026-09-04T00:00:00+00:00',
  model: {
    package: 'policyengine-us',
    version: '1.808.0',
    coreVersion: '3.30.2',
    dataset: 'populace_us_2024',
    households: 2000,
    year: 2026,
  },
  readers: {
    'gov.irs.credits.ctc.amount.base': ['ctc_child_individual_maximum'],
    'gov.irs.credits.ctc.amount.adult_dependent': ['ctc_adult_individual_maximum'],
    [CTC_FULLY_REFUNDABLE_PATH]: ['refundable_ctc'],
    'gov.irs.credits.eitc.max': ['eitc_maximum'],
    [SALT_CAP_PATH]: ['salt_cap'],
    'gov.states.ca.tax.income.credits.earned_income.phase_in.rate': ['ca_eitc'],
    [SNAP_STANDARD_DEDUCTION_PATH]: ['snap_standard_deduction'],
  },
  consumers: {
    ctc_child_individual_maximum: ['ctc_individual_maximum'],
    ctc_adult_individual_maximum: ['ctc_individual_maximum'],
    ctc_individual_maximum: ['ctc_maximum'],
    ctc_maximum: ['ctc', 'refundable_ctc'],
    ctc: ['income_tax'],
    refundable_ctc: ['income_tax'],
    income_tax: ['household_net_income'],
    eitc_maximum: ['eitc'],
    eitc: ['income_tax_refundable_credits'],
    income_tax_refundable_credits: ['ctc_limiting_tax_liability'],
    ctc_limiting_tax_liability: ['refundable_ctc'],
    salt_cap: ['salt_deduction'],
    salt_deduction: ['taxable_income'],
    ca_eitc: ['ca_income_tax'],
    snap_standard_deduction: ['snap_deductions'],
  },
};
