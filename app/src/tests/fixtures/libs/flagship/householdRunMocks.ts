import type { HouseholdCalculationResult } from '@/api/householdCalculation';
import type { PolicyEngineBundle } from '@/api/societyWideCalculation';
import { Household } from '@/models/Household';
import type { HouseholdCalculationData } from '@/types/calculation/household';
import type { MetadataState } from '@/types/metadata';
import type { SPMSelection } from '@/types/spm';

export const HOUSEHOLD_YEAR = '2026';
export const BASELINE_POLICY_ID = '2';
/** A report's own baseline policy, in place of current law. */
export const CUSTOM_BASELINE_POLICY_ID = '45678';
export const REFORM_POLICY_ID = '98765';
export const CREATED_HOUSEHOLD_ID = 54321;

/** The .py bundle a calculation response names (synthetic versions, never published pins). */
export const BASELINE_RUN_BUNDLE: PolicyEngineBundle = {
  policyengine_version: '9.1.0',
  model_version: '8.1.0',
  data_version: null,
  dataset: null,
};
/** The reform's bundle differs in both versions, so a test can tell which block shows which. */
export const REFORM_RUN_BUNDLE: PolicyEngineBundle = {
  ...BASELINE_RUN_BUNDLE,
  policyengine_version: '9.2.0',
  model_version: '8.2.0',
};
/** The SPM settings a US calculation response echoes. */
export const NATIONAL_SPM_CONFIG: SPMSelection = { geography_kind: 'national' };

/** One policy's calculation as API v1's household route answers it: the result and how it was made. */
export function calculationResponse(
  result: HouseholdCalculationData,
  provenance: Omit<HouseholdCalculationResult, 'result'> = {}
): HouseholdCalculationResult {
  return { result, policyengine_bundle: null, ...provenance };
}

/** A country whose household results v3 does not list (no rows of taxes and benefits). */
export const COUNTRY_WITHOUT_HOUSEHOLD_RESULT_ROWS = 'ca';

/** A married couple with two children, as the household builder sends it to API v1. */
export const US_COUPLE_WITH_CHILDREN_PAYLOAD = Household.starter('us', HOUSEHOLD_YEAR)
  .withBuilderMaritalStatus(HOUSEHOLD_YEAR, 'married')
  .withBuilderChildCount(HOUSEHOLD_YEAR, 2)
  .toV1CreationPayload();

interface ResultValues {
  netIncome: number;
  incomeTax: number;
  stateIncomeTax: number;
  payrollTax?: number;
  selfEmploymentTax?: number;
  benefits?: number;
  /** The Child Tax Credit received (`ctc_value`). */
  ctcValue?: number;
  /** The gross Child Tax Credit entitlement (`ctc`); the received credit when unset. */
  grossCtc?: number;
  eitc?: number;
  /** The federal income tax before its credits, and the credits that lower it, as the model calculates them. */
  calculatedFederalTax?: { beforeCredits: number; nonRefundable: number; refundable: number };
  stateCtc?: number;
  stateEitc?: number;
  stateCdcc?: number;
  snap?: number;
  medicaid?: number;
  /** The health coverage net income counts: none, unless a policy counts it. */
  healthBenefits?: number;
  /** The Premium Tax Credit the household could claim (`aca_ptc`). */
  availablePremiumTaxCredit?: number;
  /** The Premium Tax Credit net income counts; a model version may have no such amount. */
  countedPremiumTaxCredit?: number;
}

const at = (value: number | string) => ({ [HOUSEHOLD_YEAR]: value });

/**
 * A calculated household as the v1 API returns it: snake-case group keys,
 * each variable keyed by year, two adults in one tax unit.
 */
export function householdResult({
  netIncome,
  incomeTax,
  stateIncomeTax,
  payrollTax = 6500,
  selfEmploymentTax = 0,
  benefits = 0,
  ctcValue = 0,
  grossCtc = ctcValue,
  eitc = 0,
  calculatedFederalTax,
  stateCtc = 0,
  stateEitc = 0,
  stateCdcc = 0,
  snap = 0,
  medicaid = 0,
  healthBenefits = 0,
  availablePremiumTaxCredit = 0,
  countedPremiumTaxCredit,
}: ResultValues): HouseholdCalculationData {
  return {
    people: {
      you: {
        age: at(30),
        self_employment_tax: at(selfEmploymentTax),
        ssi: at(0),
        medicaid: at(medicaid),
      },
      'your partner': { age: at(30), self_employment_tax: at(0), ssi: at(0) },
    },
    households: {
      'your household': {
        members: ['you', 'your partner'],
        household_net_income: at(netIncome),
        household_benefits: at(benefits),
        household_health_benefits: at(healthBenefits),
        state_name: at('NY'),
      },
    },
    tax_units: {
      'your tax unit': {
        members: ['you', 'your partner'],
        income_tax: at(incomeTax),
        state_income_tax: at(stateIncomeTax),
        local_income_tax: at(0),
        employee_payroll_tax: at(payrollTax),
        ctc: at(grossCtc),
        ctc_value: at(ctcValue),
        eitc: at(eitc),
        ...(calculatedFederalTax && {
          income_tax_before_credits: at(calculatedFederalTax.beforeCredits),
          income_tax_capped_non_refundable_credits: at(calculatedFederalTax.nonRefundable),
          income_tax_refundable_credits: at(calculatedFederalTax.refundable),
        }),
        state_ctc: at(stateCtc),
        state_eitc: at(stateEitc),
        state_cdcc: at(stateCdcc),
        aca_ptc: at(availablePremiumTaxCredit),
        ...(countedPremiumTaxCredit !== undefined && {
          premium_tax_credit_in_force: at(countedPremiumTaxCredit),
        }),
      },
    },
    spm_units: {
      'your household': { members: ['you', 'your partner'], snap: at(snap) },
    },
  } as unknown as HouseholdCalculationData;
}

export const BASELINE_RESULT = householdResult({
  netIncome: 72000,
  incomeTax: 3000,
  stateIncomeTax: 2500,
  ctcValue: 4400,
  benefits: 1200,
  snap: 1200,
});

/** A bigger Child Tax Credit: $1,000 less federal income tax. */
export const REFORM_RESULT = householdResult({
  netIncome: 73000,
  incomeTax: 2000,
  stateIncomeTax: 2500,
  ctcValue: 5400,
  benefits: 1200,
  snap: 1200,
});

/**
 * A married couple with two children and $90,000 of earnings, whose Child
 * Tax Credit rises from $2,200 to $3,600 per child: it takes the rest of
 * their federal income tax ($2,040), and they are paid what is left ($760).
 * Beside the credit they receive, the model gives those two amounts, which
 * are the deepest parts of their net income that change.
 */
function riveraFamilyResult({
  netIncome,
  ctcValue,
  taxBeforeRefundableCredits,
  refundableCtc,
}: Record<
  'netIncome' | 'ctcValue' | 'taxBeforeRefundableCredits' | 'refundableCtc',
  number
>): HouseholdCalculationData {
  const incomeTax = taxBeforeRefundableCredits - refundableCtc;
  const result = householdResult({
    netIncome,
    incomeTax,
    stateIncomeTax: 2500,
    ctcValue,
  }) as unknown as Record<string, Record<string, object>>;
  const withAmounts = (group: string, name: string, amounts: object) => ({
    [group]: { [name]: { ...result[group][name], ...amounts } },
  });
  return {
    ...result,
    ...withAmounts('households', 'your household', {
      household_tax: at(incomeTax + 2500 + 6500),
    }),
    ...withAmounts('tax_units', 'your tax unit', {
      income_tax_before_refundable_credits: at(taxBeforeRefundableCredits),
      refundable_ctc: at(refundableCtc),
    }),
  } as unknown as HouseholdCalculationData;
}
export const RIVERA_FAMILY_RESULT = riveraFamilyResult({
  netIncome: 78575,
  ctcValue: 4400,
  taxBeforeRefundableCredits: 2040,
  refundableCtc: 0,
});
export const RIVERA_FAMILY_LARGER_CREDIT_RESULT = riveraFamilyResult({
  netIncome: 81375,
  ctcValue: 7200,
  taxBeforeRefundableCredits: 0,
  refundableCtc: 760,
});

const modelVariable = (
  entity: string,
  label: string,
  parts: { adds?: string[]; subtracts?: string[] } = {}
) => ({ entity, label, adds: parts.adds ?? null, subtracts: parts.subtracts ?? null });

/** Net income's parts as the US model describes them, down to the two that the Rivera family's credit moves. */
export const US_NET_INCOME_METADATA = {
  entities: { household: { plural: 'households' }, tax_unit: { plural: 'tax_units' } },
  variables: {
    household_net_income: modelVariable('household', 'net income', {
      subtracts: ['household_tax'],
    }),
    household_tax: modelVariable('household', 'household tax', { adds: ['income_tax'] }),
    income_tax: modelVariable('tax_unit', 'Federal income tax', {
      adds: ['income_tax_before_refundable_credits'],
      subtracts: ['refundable_ctc'],
    }),
    income_tax_before_refundable_credits: modelVariable(
      'tax_unit',
      'Federal income tax before refundable credits'
    ),
    refundable_ctc: modelVariable('tax_unit', 'refundable CTC'),
  },
} as unknown as Partial<MetadataState>;

/** The federal tax change plus $40 more net income from nothing listed. */
export const REFORM_RESULT_WITH_REMAINDER = householdResult({
  netIncome: 73040,
  incomeTax: 2000,
  stateIncomeTax: 2500,
  ctcValue: 5400,
  benefits: 1200,
  snap: 1200,
});

/** A loss for the household: $600 more state income tax and $300 less SNAP. */
export const REFORM_RESULT_LOSS = householdResult({
  netIncome: 71100,
  incomeTax: 3000,
  stateIncomeTax: 3100,
  ctcValue: 4400,
  benefits: 900,
  snap: 900,
});

/**
 * A low-earning single parent of two: the gross Child Tax Credit is
 * $4,400, but only $1,125 of it is refundable on $10,000 of earnings.
 */
export const LOW_EARNER_BASELINE_RESULT = householdResult({
  netIncome: 22000,
  incomeTax: -1125,
  stateIncomeTax: 0,
  ctcValue: 1125,
  grossCtc: 4400,
});

/** A bigger credit that the household cannot claim: only the gross amount moves. */
export const LOW_EARNER_REFORM_RESULT = householdResult({
  netIncome: 22000,
  incomeTax: -1125,
  stateIncomeTax: 0,
  ctcValue: 1125,
  grossCtc: 6000,
});

/** A single parent of two in California with $38,000 of earnings, as policyengine-us calculated them. */
const CALIFORNIA_PARENT = {
  netIncome: 52249,
  incomeTax: -7359,
  stateIncomeTax: 0,
  payrollTax: 3401,
  ctcValue: 4400,
  eitc: 4344,
  benefits: 3361,
  snap: 1122,
};
export const CALIFORNIA_PARENT_RESULT = householdResult(CALIFORNIA_PARENT);
/** The two lowest federal rates up 2 points, a bigger Child Tax Credit and more SNAP. */
export const CALIFORNIA_PARENT_HIGHER_TAX_CREDIT_AND_BENEFIT_RESULT = householdResult({
  ...CALIFORNIA_PARENT,
  netIncome: 54035,
  incomeTax: -7744,
  ctcValue: 5062,
  benefits: 4762,
  snap: 2523,
});
/** The two lowest federal rates down 2 points, and no SNAP. The credits stay as they are. */
export const CALIFORNIA_PARENT_LOWER_TAX_AND_BENEFIT_RESULT = householdResult({
  ...CALIFORNIA_PARENT,
  netIncome: 51404,
  incomeTax: -7636,
  benefits: 2239,
  snap: 0,
});
/** $500 more of a benefit that has no row of its own. */
export const CALIFORNIA_PARENT_MORE_OF_ANOTHER_BENEFIT_RESULT = householdResult({
  ...CALIFORNIA_PARENT,
  netIncome: 52749,
  benefits: 3861,
});

/** More SNAP, and more of a benefit that has no row of its own. */
export const CALIFORNIA_PARENT_MORE_BENEFITS_RESULT = householdResult({
  ...CALIFORNIA_PARENT,
  netIncome: 52399,
  snap: 1222,
  benefits: 3511,
});

/**
 * The same parent, with the Premium Tax Credit that newer model versions
 * count, and the federal income tax abolished: the total is 0, though the
 * model still calculates the credits.
 */
const CALIFORNIA_PARENT_WITH_PREMIUM_TAX_CREDIT = {
  ...CALIFORNIA_PARENT,
  netIncome: 51656,
  calculatedFederalTax: { beforeCredits: 1385, nonRefundable: 1385, refundable: 7359 },
  availablePremiumTaxCredit: 6340,
  countedPremiumTaxCredit: 6340,
};
export const CALIFORNIA_PARENT_WITH_PREMIUM_TAX_CREDIT_RESULT = householdResult(
  CALIFORNIA_PARENT_WITH_PREMIUM_TAX_CREDIT
);
export const CALIFORNIA_PARENT_WITHOUT_FEDERAL_TAX_RESULT = householdResult({
  ...CALIFORNIA_PARENT_WITH_PREMIUM_TAX_CREDIT,
  netIncome: 37957,
  incomeTax: 0,
  countedPremiumTaxCredit: 0,
});

/** The same parent with $120,000 of earnings, whose tax is more than their credit; then without the tax. */
const HIGHER_EARNING_PARENT = {
  netIncome: 98757,
  incomeTax: 9588,
  stateIncomeTax: 3143,
  ctcValue: 4400,
  calculatedFederalTax: { beforeCredits: 13988, nonRefundable: 4400, refundable: 0 },
  benefits: 2239,
};
export const HIGHER_EARNING_PARENT_RESULT = householdResult(HIGHER_EARNING_PARENT);
export const HIGHER_EARNING_PARENT_WITHOUT_FEDERAL_TAX_RESULT = householdResult({
  ...HIGHER_EARNING_PARENT,
  netIncome: 108345,
  incomeTax: 0,
});

/** A household whose credit is exactly its tax, so it owes none; then both are $277 larger. */
const TAX_USED_UP = { netIncome: 40000, incomeTax: 0, stateIncomeTax: 0 };
export const TAX_USED_UP_RESULT = householdResult({
  ...TAX_USED_UP,
  ctcValue: 1385,
  calculatedFederalTax: { beforeCredits: 1385, nonRefundable: 1385, refundable: 0 },
});
export const HIGHER_TAX_USED_UP_RESULT = householdResult({
  ...TAX_USED_UP,
  ctcValue: 1662,
  calculatedFederalTax: { beforeCredits: 1662, nonRefundable: 1662, refundable: 0 },
});

/** A household with three state credits; then a higher state tax and a larger state child tax credit. */
const STATE_CREDITS_HOUSEHOLD = {
  netIncome: 50000,
  incomeTax: 0,
  stateIncomeTax: 800,
  stateCtc: 1000,
  stateEitc: 500,
  stateCdcc: 200,
};
export const STATE_CREDITS_RESULT = householdResult(STATE_CREDITS_HOUSEHOLD);
export const HIGHER_STATE_TAX_AND_CREDIT_RESULT = householdResult({
  ...STATE_CREDITS_HOUSEHOLD,
  netIncome: 49800,
  stateIncomeTax: 1000,
  stateCtc: 1200,
});

/** A single adult in Ohio with $90,000 of earnings, who has no credits. */
const OHIO_ADULT = {
  netIncome: 70107,
  incomeTax: 10970,
  stateIncomeTax: 2038,
  payrollTax: 6885,
};
export const OHIO_ADULT_RESULT = householdResult(OHIO_ADULT);
export const OHIO_ADULT_HIGHER_TAX_RESULT = householdResult({
  ...OHIO_ADULT,
  netIncome: 69099,
  incomeTax: 11978,
});
/** $500 of a benefit that has no row of its own, for a household without benefits. */
export const OHIO_ADULT_WITH_A_BENEFIT_RESULT = householdResult({
  ...OHIO_ADULT,
  netIncome: 70607,
  benefits: 500,
});

/** A household whose Medicaid is worth $6,000, which its net income leaves out. */
const MEDICAID_HOUSEHOLD = { netIncome: 22000, incomeTax: 0, stateIncomeTax: 0, medicaid: 6000 };
export const MEDICAID_RESULT = householdResult(MEDICAID_HOUSEHOLD);
export const MEDICAID_LOST_RESULT = householdResult({ ...MEDICAID_HOUSEHOLD, medicaid: 0 });
/** The same two under policies whose net income counts health coverage. */
export const COUNTED_MEDICAID_RESULT = householdResult({
  ...MEDICAID_HOUSEHOLD,
  netIncome: 28000,
  benefits: 6000,
  healthBenefits: 6000,
});
export const COUNTED_MEDICAID_LOST_RESULT = householdResult({
  ...MEDICAID_HOUSEHOLD,
  medicaid: 0,
});

/** A household that could claim $5,000 of Premium Tax Credit, and one that could claim $2,000. */
const MARKETPLACE_HOUSEHOLD = { netIncome: 50000, incomeTax: 3000, stateIncomeTax: 0 };
export const PREMIUM_TAX_CREDIT_RESULT = householdResult({
  ...MARKETPLACE_HOUSEHOLD,
  availablePremiumTaxCredit: 5000,
});
export const SMALLER_PREMIUM_TAX_CREDIT_RESULT = householdResult({
  ...MARKETPLACE_HOUSEHOLD,
  availablePremiumTaxCredit: 2000,
});
/** The same two from a model version whose net income counts the credit. */
export const COUNTED_PREMIUM_TAX_CREDIT_RESULT = householdResult({
  ...MARKETPLACE_HOUSEHOLD,
  availablePremiumTaxCredit: 5000,
  countedPremiumTaxCredit: 5000,
});
export const COUNTED_SMALLER_PREMIUM_TAX_CREDIT_RESULT = householdResult({
  ...MARKETPLACE_HOUSEHOLD,
  netIncome: 47000,
  availablePremiumTaxCredit: 2000,
  countedPremiumTaxCredit: 2000,
});

/** The credit from a model version whose net income has it among the health coverage, once a policy counts that. */
export const PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT = householdResult({
  ...MARKETPLACE_HOUSEHOLD,
  netIncome: 55000,
  benefits: 5000,
  healthBenefits: 5000,
  availablePremiumTaxCredit: 5000,
});
export const SMALLER_PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT = householdResult({
  ...MARKETPLACE_HOUSEHOLD,
  netIncome: 52000,
  benefits: 2000,
  healthBenefits: 2000,
  availablePremiumTaxCredit: 2000,
});

/** A household without federal income tax or its credits, then with that tax abolished: it loses the Premium Tax Credit. */
const UNTAXED_MARKETPLACE_HOUSEHOLD = {
  netIncome: 60203,
  incomeTax: 0,
  stateIncomeTax: 0,
  calculatedFederalTax: { beforeCredits: 0, nonRefundable: 0, refundable: 0 },
  availablePremiumTaxCredit: 32203,
  countedPremiumTaxCredit: 32203,
};
export const UNTAXED_MARKETPLACE_RESULT = householdResult(UNTAXED_MARKETPLACE_HOUSEHOLD);
export const UNTAXED_MARKETPLACE_WITHOUT_FEDERAL_TAX_RESULT = householdResult({
  ...UNTAXED_MARKETPLACE_HOUSEHOLD,
  netIncome: 28000,
  countedPremiumTaxCredit: 0,
});

/**
 * A household whose income is too high for the Premium Tax Credit; then
 * with the credit extended to that income and the federal income tax
 * abolished, so that the household still gets none.
 */
const TOO_HIGH_INCOME_FOR_PREMIUM_TAX_CREDIT = {
  netIncome: 58000,
  incomeTax: 6500,
  stateIncomeTax: 0,
  calculatedFederalTax: { beforeCredits: 6500, nonRefundable: 0, refundable: 0 },
  countedPremiumTaxCredit: 0,
};
export const TOO_HIGH_INCOME_FOR_PREMIUM_TAX_CREDIT_RESULT = householdResult(
  TOO_HIGH_INCOME_FOR_PREMIUM_TAX_CREDIT
);
export const EXTENDED_PREMIUM_TAX_CREDIT_WITHOUT_FEDERAL_TAX_RESULT = householdResult({
  ...TOO_HIGH_INCOME_FOR_PREMIUM_TAX_CREDIT,
  netIncome: 64500,
  incomeTax: 0,
  availablePremiumTaxCredit: 8330,
});

/** A household that could have the Premium Tax Credit but doesn't use it, then with a smaller one to use. */
export const UNUSED_PREMIUM_TAX_CREDIT_RESULT = householdResult({
  ...MARKETPLACE_HOUSEHOLD,
  availablePremiumTaxCredit: 5000,
  countedPremiumTaxCredit: 0,
});
export const UNUSED_SMALLER_PREMIUM_TAX_CREDIT_RESULT = householdResult({
  ...MARKETPLACE_HOUSEHOLD,
  availablePremiumTaxCredit: 2000,
  countedPremiumTaxCredit: 0,
});

/** The credit among the benefits, then with the federal income tax abolished: that model version keeps the credit. */
const TAXED_PREMIUM_TAX_CREDIT_IN_BENEFITS = {
  ...MARKETPLACE_HOUSEHOLD,
  netIncome: 55000,
  calculatedFederalTax: { beforeCredits: 3000, nonRefundable: 0, refundable: 0 },
  benefits: 5000,
  healthBenefits: 5000,
  availablePremiumTaxCredit: 5000,
};
export const TAXED_PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT = householdResult(
  TAXED_PREMIUM_TAX_CREDIT_IN_BENEFITS
);
export const PREMIUM_TAX_CREDIT_IN_BENEFITS_WITHOUT_FEDERAL_TAX_RESULT = householdResult({
  ...TAXED_PREMIUM_TAX_CREDIT_IN_BENEFITS,
  netIncome: 58000,
  incomeTax: 0,
});

interface UkResultValues {
  netIncome: number;
  incomeTax: number;
  nationalInsurance: number;
  councilTax?: number;
  councilTaxReduction?: number;
  universalCredit?: number;
  childBenefit?: number;
  statePension?: number;
  pensionCredit?: number;
  /** The total of the benefits, where it isn't those above. */
  benefits?: number;
  highValueCouncilTaxSurcharge?: number;
  /** The total of the taxes, where it isn't the first three above. */
  taxes?: number;
}

/**
 * A calculated UK household as the v1 API returns it: people, one benefit
 * unit ("benunits") and one household. Benefits are the household's
 * total; Council Tax Reduction is one of them.
 */
export function ukHouseholdResult({
  netIncome,
  incomeTax,
  nationalInsurance,
  councilTax = 0,
  councilTaxReduction = 0,
  universalCredit = 0,
  childBenefit = 0,
  statePension = 0,
  pensionCredit = 0,
  benefits = universalCredit + childBenefit + councilTaxReduction + statePension + pensionCredit,
  highValueCouncilTaxSurcharge = 0,
  taxes = incomeTax + nationalInsurance + councilTax,
}: UkResultValues): HouseholdCalculationData {
  return {
    people: {
      you: {
        age: at(30),
        income_tax: at(incomeTax),
        national_insurance: at(nationalInsurance),
        state_pension: at(statePension),
      },
    },
    benunits: {
      'your benefit unit': {
        members: ['you'],
        universal_credit: at(universalCredit),
        child_benefit: at(childBenefit),
        pension_credit: at(pensionCredit),
      },
    },
    households: {
      'your household': {
        members: ['you'],
        household_net_income: at(netIncome),
        household_benefits: at(benefits),
        household_tax: at(taxes),
        council_tax: at(councilTax),
        high_value_council_tax_surcharge: at(highValueCouncilTaxSurcharge),
        council_tax_reduction: at(councilTaxReduction),
        region: at('LONDON'),
      },
    },
  } as unknown as HouseholdCalculationData;
}

/**
 * A single adult earning £30,000 in 2026 under current law, as the UK API
 * calculated it: £24,939.55 net of £3,486 Income Tax, £1,394.40 National
 * Insurance and a £180 TV licence.
 */
export const UK_BASELINE_RESULT = ukHouseholdResult({
  netIncome: 24939.55,
  incomeTax: 3486,
  nationalInsurance: 1394.4,
});

/** A higher personal allowance: £500 less Income Tax. */
export const UK_REFORM_RESULT = ukHouseholdResult({
  netIncome: 25439.55,
  incomeTax: 2986,
  nationalInsurance: 1394.4,
});

/** A renting family on Universal Credit and Child Benefit, with a £1,800 Council Tax bill. */
export const UK_FAMILY_BASELINE_RESULT = ukHouseholdResult({
  netIncome: 34588.01,
  incomeTax: 486,
  nationalInsurance: 194.4,
  councilTax: 1800,
  universalCredit: 19911.06,
  childBenefit: 2337.4,
});

/** £600 more Universal Credit, and £300 of Council Tax Reduction. */
export const UK_FAMILY_REFORM_RESULT = ukHouseholdResult({
  netIncome: 35488.01,
  incomeTax: 486,
  nationalInsurance: 194.4,
  councilTax: 1800,
  councilTaxReduction: 300,
  universalCredit: 20511.06,
  childBenefit: 2337.4,
});

/** A single parent of two with £24,000 of earnings, as policyengine-uk calculated them. */
export const UK_PARENT_RESULT = ukHouseholdResult({
  netIncome: 38940.58,
  incomeTax: 2286,
  nationalInsurance: 914.4,
  universalCredit: 13371.78,
  childBenefit: 2337.4,
});
/** The basic rate of Income Tax up 2 points, which also raises their Universal Credit. */
export const UK_PARENT_HIGHER_TAX_RESULT = ukHouseholdResult({
  netIncome: 38837.71,
  incomeTax: 2514.6,
  nationalInsurance: 914.4,
  universalCredit: 13497.51,
  childBenefit: 2337.4,
});

/**
 * A single parent of one in Merton with £9,000 of earnings, as
 * policyengine-uk calculated them, then with council tax abolished: the
 * benefits lose the reduction, though the model still calculates it.
 */
const MERTON_PARENT = {
  netIncome: 17061,
  incomeTax: 0,
  nationalInsurance: 0,
  councilTax: 1800,
  councilTaxReduction: 53,
  universalCredit: 8482,
  childBenefit: 1407,
  benefits: 10041,
  taxes: 1980,
};
export const MERTON_PARENT_RESULT = ukHouseholdResult(MERTON_PARENT);
export const MERTON_PARENT_WITHOUT_COUNCIL_TAX_RESULT = ukHouseholdResult({
  ...MERTON_PARENT,
  netIncome: 18808,
  benefits: 9988,
  taxes: 180,
});

/**
 * A pensioner in Glasgow whose Council Tax Reduction is their whole
 * Council Tax, as policyengine-uk calculated them; then with council tax
 * abolished and a basic income of £10 a week; then with council tax
 * abolished and a land value tax of £660 for them; then with every benefit
 * 5% lower, which the model takes off the total alone.
 */
const GLASGOW_PENSIONER = {
  netIncome: 12569,
  incomeTax: 0,
  nationalInsurance: 0,
  councilTax: 1500,
  councilTaxReduction: 1500,
  statePension: 9000,
  pensionCredit: 3376,
  benefits: 14249,
  taxes: 1680,
};
export const GLASGOW_PENSIONER_RESULT = ukHouseholdResult(GLASGOW_PENSIONER);
export const GLASGOW_PENSIONER_WITHOUT_COUNCIL_TAX_WITH_BASIC_INCOME_RESULT = ukHouseholdResult({
  ...GLASGOW_PENSIONER,
  netIncome: 13089,
  benefits: 13269,
  taxes: 180,
});
export const GLASGOW_PENSIONER_WITH_LAND_VALUE_TAX_FOR_COUNCIL_TAX_RESULT = ukHouseholdResult({
  ...GLASGOW_PENSIONER,
  netIncome: 11909,
  benefits: 12749,
  taxes: 840,
});
export const GLASGOW_PENSIONER_WITH_LOWER_BENEFITS_RESULT = ukHouseholdResult({
  ...GLASGOW_PENSIONER,
  netIncome: 11857,
  benefits: 13537,
});

/** The owner of a home worth £3 million, with the surcharge on it; then with council tax abolished, and the surcharge with it. */
const HIGH_VALUE_HOME_OWNER = {
  netIncome: 70000,
  incomeTax: 27432,
  nationalInsurance: 4011,
  councilTax: 3800,
  highValueCouncilTaxSurcharge: 3500,
  taxes: 38923,
};
export const HIGH_VALUE_HOME_OWNER_RESULT = ukHouseholdResult(HIGH_VALUE_HOME_OWNER);
export const HIGH_VALUE_HOME_OWNER_WITHOUT_COUNCIL_TAX_RESULT = ukHouseholdResult({
  ...HIGH_VALUE_HOME_OWNER,
  netIncome: 77300,
  taxes: 31623,
});

/**
 * Issue #358's UK household, in the report's year: an adult earning £100
 * and a dependant aged 10 earning £10, in one benefit unit, with a BRMA,
 * region and local authority that name different places. API v1 once
 * failed to calculate it; policyengine-uk 2.130.1 calculates it.
 */
export const ISSUE_358_HOUSEHOLD = Household.fromV1CreationPayload({
  country_id: 'uk',
  data: {
    people: {
      you: { age: at(40), employment_income: at(100) },
      'your first dependent': { age: at(10), employment_income: at(10) },
    },
    benunits: { 'your benefit unit': { members: ['you', 'your first dependent'] } },
    households: {
      'your household': {
        members: ['you', 'your first dependent'],
        brma: at('AYLESBURY'),
        region: at('NORTH_EAST'),
        local_authority: at('ABERDEENSHIRE'),
      },
    },
  },
});

/**
 * Issue #562's UK household: a couple and a child, built with the
 * household builder's own controls, with an input set on the benefit unit
 * (it opts out of Child Benefit) rather than on a person or the household.
 */
export const UK_COUPLE_WITH_BENEFIT_UNIT_INPUT = Household.starter('uk', HOUSEHOLD_YEAR)
  .withBuilderMaritalStatus(HOUSEHOLD_YEAR, 'married')
  .withBuilderChildCount(HOUSEHOLD_YEAR, 1)
  .setGroupVariableAtYear(
    'benunits',
    'your benefit unit',
    'child_benefit_opts_out',
    HOUSEHOLD_YEAR,
    true
  );
