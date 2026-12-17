import type { BillHouseholdExamples, HouseholdExample } from '@/api/billFeed';

/** The year a Georgia child tax credit bill's example households are computed for. */
export const GA_EXAMPLE_YEAR = 2027;
export const GA_MODEL_VERSION = 'policyengine-us 2.2.2';
/** The footnote each card carries. */
export const GA_EXAMPLES_FOOTNOTE = `${GA_EXAMPLE_YEAR}, ${GA_MODEL_VERSION}`;

const at = (value: unknown) => ({ [String(GA_EXAMPLE_YEAR)]: value });
const ORDINALS = ['first', 'second', 'third'];

/**
 * A Georgia household as the tracker stores it: inputs only, in the
 * household builder's names, for the examples' year.
 */
export function georgiaSituation(adultEarnings: number[], childAges: number[]) {
  const adults = ['you', 'your partner'].slice(0, adultEarnings.length);
  const children = childAges.map((_, index) => `your ${ORDINALS[index]} dependent`);
  const members = [...adults, ...children];
  return {
    people: Object.fromEntries([
      ...adults.map((name, index) => [
        name,
        { age: at(index === 0 ? 34 : 33), employment_income: at(adultEarnings[index]) },
      ]),
      ...children.map((name, index) => [
        name,
        { age: at(childAges[index]), is_tax_unit_dependent: at(true) },
      ]),
    ]),
    tax_units: { 'your tax unit': { members } },
    families: { 'your family': { members } },
    spm_units: { 'your household': { members } },
    marital_units: Object.fromEntries([
      ['your marital unit', { members: adults }],
      ...children.map((name) => [`${name}'s marital unit`, { members: [name] }]),
    ]),
    households: { 'your household': { members, state_name: at('GA') } },
  };
}

export const SINGLE_PARENT_EXAMPLE: HouseholdExample = {
  id: 'single-parent-two-young-children',
  label: 'Single parent with two children, earning $35,000',
  reason: 'The bill doubles the credit for children under 6, and both children are under 6.',
  household: georgiaSituation([35_000], [2, 4]),
  summary: {
    adults: 1,
    children: 2,
    childrenAges: [2, 4],
    earnings: 35_000,
    filingStatus: 'HEAD_OF_HOUSEHOLD',
    state: 'GA',
  },
  baseline: {
    householdNetIncome: 41_340,
    stateIncomeTax: 912,
    federalIncomeTax: -6_134,
    householdBenefits: 4_200,
  },
  reform: {
    householdNetIncome: 41_840,
    stateIncomeTax: 412,
    federalIncomeTax: -6_134,
    householdBenefits: 4_200,
  },
  netIncomeChange: 500,
  changes: [
    { variable: 'ga_ctc', label: 'Georgia child tax credit', baseline: 500, reform: 1_000 },
  ],
};

export const MEDIAN_FAMILY_EXAMPLE: HouseholdExample = {
  id: 'married-two-children-median-income',
  label: 'Married couple with two children, earning $85,000',
  reason:
    "A typical Georgia family near the state's median household income, with one child under 6.",
  household: georgiaSituation([50_000, 35_000], [4, 9]),
  summary: {
    adults: 2,
    children: 2,
    childrenAges: [4, 9],
    earnings: 85_000,
    filingStatus: 'JOINT',
    state: 'GA',
  },
  baseline: {
    householdNetIncome: 74_655,
    stateIncomeTax: 2_820,
    federalIncomeTax: 2_310,
    householdBenefits: 0,
  },
  reform: {
    householdNetIncome: 74_905,
    stateIncomeTax: 2_570,
    federalIncomeTax: 2_310,
    householdBenefits: 0,
  },
  netIncomeChange: 250,
  changes: [{ variable: 'ga_ctc', label: 'Georgia child tax credit', baseline: 250, reform: 500 }],
};

export const HIGHER_EARNER_EXAMPLE: HouseholdExample = {
  id: 'married-two-children-above-phase-out',
  label: 'Married couple with two children, earning $200,000',
  reason: "Their income is above the bill's phase-out, so the bill leaves them unchanged.",
  household: georgiaSituation([120_000, 80_000], [3, 8]),
  summary: {
    adults: 2,
    children: 2,
    childrenAges: [3, 8],
    earnings: 200_000,
    filingStatus: 'JOINT',
    state: 'GA',
  },
  baseline: {
    householdNetIncome: 151_480,
    stateIncomeTax: 9_610,
    federalIncomeTax: 23_610,
    householdBenefits: 0,
  },
  reform: {
    householdNetIncome: 151_480,
    stateIncomeTax: 9_610,
    federalIncomeTax: 23_610,
    householdBenefits: 0,
  },
  netIncomeChange: 0,
  changes: [],
};

/** A household the bill leaves worse off, as a bill with a new phase-out can. */
export const LOSING_EXAMPLE: HouseholdExample = {
  ...HIGHER_EARNER_EXAMPLE,
  id: 'married-two-children-in-phase-out',
  label: 'Married couple with two children, earning $120,000',
  reason: 'Their income falls in the range where the bill phases the credit out.',
  household: georgiaSituation([70_000, 50_000], [3, 8]),
  baseline: {
    ...HIGHER_EARNER_EXAMPLE.baseline,
    householdNetIncome: 98_200,
    stateIncomeTax: 4_880,
  },
  reform: { ...HIGHER_EARNER_EXAMPLE.reform, householdNetIncome: 98_080, stateIncomeTax: 5_000 },
  netIncomeChange: -120,
  changes: [{ variable: 'ga_ctc', label: 'Georgia child tax credit', baseline: 250, reform: 130 }],
};

/** A Georgia child tax credit bill's three example households. */
export const GA_HOUSEHOLD_EXAMPLES: BillHouseholdExamples = {
  year: GA_EXAMPLE_YEAR,
  modelVersion: GA_MODEL_VERSION,
  examples: [SINGLE_PARENT_EXAMPLE, MEDIAN_FAMILY_EXAMPLE, HIGHER_EARNER_EXAMPLE],
};

/** Two examples, one of them a loss. */
export const TWO_HOUSEHOLD_EXAMPLES: BillHouseholdExamples = {
  ...GA_HOUSEHOLD_EXAMPLES,
  examples: [SINGLE_PARENT_EXAMPLE, LOSING_EXAMPLE],
};

const storedAmounts = (amounts: HouseholdExample['baseline']) => ({
  household_net_income: amounts.householdNetIncome,
  state_income_tax: amounts.stateIncomeTax,
  federal_income_tax: amounts.federalIncomeTax,
  household_benefits: amounts.householdBenefits,
});

/** An example as reform_impacts.household_examples stores it. */
export function storedExample(example: HouseholdExample) {
  return {
    id: example.id,
    label: example.label,
    reason: example.reason,
    household: example.household,
    summary: {
      adults: example.summary.adults,
      children: example.summary.children,
      children_ages: example.summary.childrenAges,
      earnings: example.summary.earnings,
      filing_status: example.summary.filingStatus,
      state: example.summary.state,
    },
    baseline: storedAmounts(example.baseline),
    reform: storedAmounts(example.reform),
    net_income_change: example.netIncomeChange,
    changes: example.changes,
  };
}

/** The Georgia examples as the tracker stores them. */
export const GA_STORED_HOUSEHOLD_EXAMPLES = {
  year: GA_EXAMPLE_YEAR,
  computed_at: '2027-01-20T15:00:00Z',
  model_version: GA_MODEL_VERSION,
  via: 'public_api',
  examples: GA_HOUSEHOLD_EXAMPLES.examples.map(storedExample),
};
