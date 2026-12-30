import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  compareHouseholds,
  plainHouseholdError,
  readHouseholdTotal,
  runFlagshipHouseholdPayload,
  type FlagshipHouseholdImpact,
} from '@/libs/flagship/householdRun';
import { Household } from '@/models/Household';
import {
  BASELINE_POLICY_ID,
  BASELINE_RESULT,
  BASELINE_RUN_BUNDLE,
  calculationResponse,
  CALIFORNIA_PARENT_HIGHER_TAX_CREDIT_AND_BENEFIT_RESULT,
  CALIFORNIA_PARENT_LOWER_TAX_AND_BENEFIT_RESULT,
  CALIFORNIA_PARENT_MORE_BENEFITS_RESULT,
  CALIFORNIA_PARENT_MORE_OF_ANOTHER_BENEFIT_RESULT,
  CALIFORNIA_PARENT_RESULT,
  CALIFORNIA_PARENT_WITH_PREMIUM_TAX_CREDIT_RESULT,
  CALIFORNIA_PARENT_WITHOUT_FEDERAL_TAX_RESULT,
  COUNTED_MEDICAID_LOST_RESULT,
  COUNTED_MEDICAID_RESULT,
  COUNTED_PREMIUM_TAX_CREDIT_RESULT,
  COUNTED_SMALLER_PREMIUM_TAX_CREDIT_RESULT,
  COUNTRY_WITHOUT_HOUSEHOLD_RESULT_ROWS,
  CREATED_HOUSEHOLD_ID,
  EXTENDED_PREMIUM_TAX_CREDIT_WITHOUT_FEDERAL_TAX_RESULT,
  GLASGOW_PENSIONER_RESULT,
  GLASGOW_PENSIONER_WITH_LAND_VALUE_TAX_FOR_COUNCIL_TAX_RESULT,
  GLASGOW_PENSIONER_WITH_LOWER_BENEFITS_RESULT,
  GLASGOW_PENSIONER_WITHOUT_COUNCIL_TAX_WITH_BASIC_INCOME_RESULT,
  HIGH_VALUE_HOME_OWNER_RESULT,
  HIGH_VALUE_HOME_OWNER_WITHOUT_COUNCIL_TAX_RESULT,
  HIGHER_EARNING_PARENT_RESULT,
  HIGHER_EARNING_PARENT_WITHOUT_FEDERAL_TAX_RESULT,
  HIGHER_STATE_TAX_AND_CREDIT_RESULT,
  HIGHER_TAX_USED_UP_RESULT,
  HOUSEHOLD_YEAR,
  householdResult,
  LOW_EARNER_BASELINE_RESULT,
  LOW_EARNER_REFORM_RESULT,
  MEDICAID_LOST_RESULT,
  MEDICAID_RESULT,
  MERTON_PARENT_RESULT,
  MERTON_PARENT_WITHOUT_COUNCIL_TAX_RESULT,
  NATIONAL_SPM_CONFIG,
  OHIO_ADULT_HIGHER_TAX_RESULT,
  OHIO_ADULT_RESULT,
  OHIO_ADULT_WITH_A_BENEFIT_RESULT,
  PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT,
  PREMIUM_TAX_CREDIT_IN_BENEFITS_WITHOUT_FEDERAL_TAX_RESULT,
  PREMIUM_TAX_CREDIT_RESULT,
  REFORM_POLICY_ID,
  REFORM_RESULT,
  REFORM_RESULT_LOSS,
  REFORM_RESULT_WITH_REMAINDER,
  REFORM_RUN_BUNDLE,
  SMALLER_PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT,
  SMALLER_PREMIUM_TAX_CREDIT_RESULT,
  STATE_CREDITS_RESULT,
  TAX_USED_UP_RESULT,
  TAXED_PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT,
  TOO_HIGH_INCOME_FOR_PREMIUM_TAX_CREDIT_RESULT,
  UK_BASELINE_RESULT,
  UK_FAMILY_BASELINE_RESULT,
  UK_FAMILY_REFORM_RESULT,
  UK_PARENT_HIGHER_TAX_RESULT,
  UK_PARENT_RESULT,
  UK_REFORM_RESULT,
  UNTAXED_MARKETPLACE_RESULT,
  UNTAXED_MARKETPLACE_WITHOUT_FEDERAL_TAX_RESULT,
  UNUSED_PREMIUM_TAX_CREDIT_RESULT,
  UNUSED_SMALLER_PREMIUM_TAX_CREDIT_RESULT,
  US_COUPLE_WITH_CHILDREN_PAYLOAD,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import { SPM_RECEIPT } from '@/tests/fixtures/spm/spmMocks';

const mockCreateHousehold = vi.fn();
const mockFetchHouseholdCalculation = vi.fn();

vi.mock('@/api/household', () => ({
  createHousehold: (...args: unknown[]) => mockCreateHousehold(...args),
}));
/** How each policy's calculation was made, as its response says it: nothing unless a test sets it. */
const mockCalculationProvenance = vi.fn();
vi.mock('@/api/householdCalculation', () => ({
  fetchHouseholdCalculationWithBundle: async (...args: unknown[]) =>
    calculationResponse(
      await mockFetchHouseholdCalculation(...args),
      mockCalculationProvenance(...args)
    ),
}));

describe('readHouseholdTotal', () => {
  test('given a variable in the API result then its year value is read', () => {
    expect(readHouseholdTotal(BASELINE_RESULT, 'tax_units', 'income_tax', HOUSEHOLD_YEAR)).toBe(
      3000
    );
  });

  test('given a variable the result lacks then nothing is read', () => {
    expect(readHouseholdTotal(BASELINE_RESULT, 'tax_units', 'flat_tax', HOUSEHOLD_YEAR)).toBeNull();
  });

  test('given a person variable then it sums across people', () => {
    expect(readHouseholdTotal(BASELINE_RESULT, 'people', 'age', HOUSEHOLD_YEAR)).toBe(60);
  });
});

/** A comparison's rows as its table shows them: name, amounts and effect, in whole units. */
const rowsOf = ({ changes }: FlagshipHouseholdImpact) =>
  changes.map(({ label, baseline, reform, effect }) => [
    label,
    baseline === null ? null : Math.round(baseline),
    reform === null ? null : Math.round(reform),
    Math.round(effect),
  ]);

describe('compareHouseholds', () => {
  // Anthony's visual review: the credit and the tax it lowers, both listed, read as two gains.
  test('given a bigger Child Tax Credit then the credit is the one row, and the tax it lowers is not listed again', () => {
    const impact = compareHouseholds(BASELINE_RESULT, REFORM_RESULT, HOUSEHOLD_YEAR, 'us');

    expect(impact.netIncome).toEqual({ baseline: 72000, reform: 73000, change: 1000 });
    expect(impact.changes).toEqual([
      {
        id: 'ctc_value',
        label: 'Child Tax Credit',
        variable: 'ctc_value',
        baseline: 4400,
        reform: 5400,
        effect: 1000,
      },
    ]);
  });

  test('given a tax, a credit in it and a benefit that all rise then each is a row, the tax without its credits', () => {
    const impact = compareHouseholds(
      CALIFORNIA_PARENT_RESULT,
      CALIFORNIA_PARENT_HIGHER_TAX_CREDIT_AND_BENEFIT_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    // The Earned Income Tax Credit stays as it is, so it has no row; the tax still leaves it out.
    expect(rowsOf(impact)).toEqual([
      ['Federal income tax before credits', 1385, 1662, -277],
      ['Child Tax Credit', 4400, 5062, 662],
      ['SNAP', 1122, 2523, 1401],
    ]);
  });

  test('given a tax that falls while its credits stay then the tax is still the amount before credits', () => {
    const impact = compareHouseholds(
      CALIFORNIA_PARENT_RESULT,
      CALIFORNIA_PARENT_LOWER_TAX_AND_BENEFIT_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([
      ['Federal income tax before credits', 1385, 1108, 277],
      ['SNAP', 1122, 0, -1122],
    ]);
  });

  test('given a household without credits then its tax has its own name, and the description of its variable', () => {
    const impact = compareHouseholds(
      OHIO_ADULT_RESULT,
      OHIO_ADULT_HIGHER_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(impact.changes).toEqual([
      {
        id: 'federal_income_tax',
        label: 'Federal income tax',
        variable: 'income_tax',
        baseline: 10970,
        reform: 11978,
        effect: -1008,
      },
    ]);
  });

  test('given a benefit without a row of its own then the rest of the benefits is a row', () => {
    const withSnap = compareHouseholds(
      CALIFORNIA_PARENT_RESULT,
      CALIFORNIA_PARENT_MORE_OF_ANOTHER_BENEFIT_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );
    const withoutBenefits = compareHouseholds(
      OHIO_ADULT_RESULT,
      OHIO_ADULT_WITH_A_BENEFIT_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(withSnap)).toEqual([['Other benefits', 2239, 2739, 500]]);
    expect(rowsOf(withoutBenefits)).toEqual([['Benefits', 0, 500, 500]]);
  });

  test('given a benefit with a row and one without that both rise then the rest of the benefits comes last', () => {
    const impact = compareHouseholds(
      CALIFORNIA_PARENT_RESULT,
      CALIFORNIA_PARENT_MORE_BENEFITS_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([
      ['SNAP', 1122, 1222, 100],
      ['Other benefits', 2239, 2289, 50],
    ]);
  });

  test('given a state tax and a state credit that both rise then the tax leaves out all three state credits', () => {
    const impact = compareHouseholds(
      STATE_CREDITS_RESULT,
      HIGHER_STATE_TAX_AND_CREDIT_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([
      ['State income tax before credits', 2500, 2900, -400],
      ['State child tax credit', 1000, 1200, 200],
    ]);
  });

  // The model still calculates the credits of an abolished tax: added back, they read as a tax still owed.
  test('given an abolished federal income tax then its credits go with it', () => {
    const refunded = compareHouseholds(
      CALIFORNIA_PARENT_WITH_PREMIUM_TAX_CREDIT_RESULT,
      CALIFORNIA_PARENT_WITHOUT_FEDERAL_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );
    const owing = compareHouseholds(
      HIGHER_EARNING_PARENT_RESULT,
      HIGHER_EARNING_PARENT_WITHOUT_FEDERAL_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(refunded)).toEqual([
      ['Federal income tax before credits', 1385, 0, 1385],
      ['Child Tax Credit', 4400, 0, -4400],
      ['Earned Income Tax Credit', 4344, 0, -4344],
      ['Premium Tax Credit', 6340, 0, -6340],
    ]);
    expect(rowsOf(owing)).toEqual([
      ['Federal income tax before credits', 13988, 0, 13988],
      ['Child Tax Credit', 4400, 0, -4400],
    ]);
  });

  test('given an abolished federal income tax and a household without any then its Premium Tax Credit goes too', () => {
    const impact = compareHouseholds(
      UNTAXED_MARKETPLACE_RESULT,
      UNTAXED_MARKETPLACE_WITHOUT_FEDERAL_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([['Premium Tax Credit', 32203, 0, -32203]]);
  });

  test('given an abolished federal income tax and a Premium Tax Credit extended to a household then it still gets none', () => {
    const impact = compareHouseholds(
      TOO_HIGH_INCOME_FOR_PREMIUM_TAX_CREDIT_RESULT,
      EXTENDED_PREMIUM_TAX_CREDIT_WITHOUT_FEDERAL_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([['Federal income tax', 6500, 0, 6500]]);
  });

  test('given a smaller Premium Tax Credit that a household does not use then its amounts stay, with no effect', () => {
    const impact = compareHouseholds(
      UNUSED_PREMIUM_TAX_CREDIT_RESULT,
      UNUSED_SMALLER_PREMIUM_TAX_CREDIT_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([['Premium Tax Credit', 5000, 2000, 0]]);
  });

  test('given an abolished federal income tax and a Premium Tax Credit among the benefits then the credit stays', () => {
    const impact = compareHouseholds(
      TAXED_PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT,
      PREMIUM_TAX_CREDIT_IN_BENEFITS_WITHOUT_FEDERAL_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([['Federal income tax', 3000, 0, 3000]]);
  });

  test('given a credit that uses up the whole tax then no tax owed is not an abolished tax', () => {
    const impact = compareHouseholds(
      TAX_USED_UP_RESULT,
      HIGHER_TAX_USED_UP_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([
      ['Federal income tax before credits', 1385, 1662, -277],
      ['Child Tax Credit', 1385, 1662, 277],
    ]);
  });

  test('given results without the tax itself then its credit is a row, and no tax is made up from it', () => {
    const [baseline, reform] = [BASELINE_RESULT, REFORM_RESULT].map((result) => {
      const withoutTax = structuredClone(result);
      delete (withoutTax as unknown as Record<string, Record<string, Record<string, unknown>>>)
        .tax_units['your tax unit'].income_tax;
      return withoutTax;
    });

    expect(rowsOf(compareHouseholds(baseline, reform, HOUSEHOLD_YEAR, 'us'))).toEqual([
      ['Child Tax Credit', 4400, 5400, 1000],
    ]);
  });

  test('given a bigger gross Child Tax Credit the household cannot claim then no credit is listed', () => {
    const impact = compareHouseholds(
      LOW_EARNER_BASELINE_RESULT,
      LOW_EARNER_REFORM_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(impact.netIncome.change).toBe(0);
    expect(impact.changes).toEqual([]);
  });

  test('given a Child Tax Credit then the row is the credit received, not the gross amount', () => {
    const impact = compareHouseholds(
      LOW_EARNER_BASELINE_RESULT,
      householdResult({
        netIncome: 22375,
        incomeTax: -1500,
        stateIncomeTax: 0,
        ctcValue: 1500,
        grossCtc: 6000,
      }),
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([['Child Tax Credit', 1125, 1500, 375]]);
  });

  test('given Medicaid that net income leaves out then losing it is a row without an effect on net income', () => {
    const impact = compareHouseholds(MEDICAID_RESULT, MEDICAID_LOST_RESULT, HOUSEHOLD_YEAR, 'us');

    expect(rowsOf(impact)).toEqual([['Medicaid', 6000, 0, 0]]);
  });

  test('given Medicaid that net income counts then losing it lowers net income by its worth', () => {
    const impact = compareHouseholds(
      COUNTED_MEDICAID_RESULT,
      COUNTED_MEDICAID_LOST_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([['Medicaid', 6000, 0, -6000]]);
  });

  test('given a smaller Premium Tax Credit then its effect is the part that net income counts', () => {
    const leftOut = compareHouseholds(
      PREMIUM_TAX_CREDIT_RESULT,
      SMALLER_PREMIUM_TAX_CREDIT_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );
    const counted = compareHouseholds(
      COUNTED_PREMIUM_TAX_CREDIT_RESULT,
      COUNTED_SMALLER_PREMIUM_TAX_CREDIT_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(leftOut)).toEqual([['Premium Tax Credit', 5000, 2000, 0]]);
    expect(rowsOf(counted)).toEqual([['Premium Tax Credit', 5000, 2000, -3000]]);
  });

  test('given a Premium Tax Credit that net income has among the benefits then a smaller one is one row', () => {
    const impact = compareHouseholds(
      PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT,
      SMALLER_PREMIUM_TAX_CREDIT_IN_BENEFITS_RESULT,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([['Premium Tax Credit', 5000, 2000, -3000]]);
  });

  test('given net income moving beyond the listed parts then the rest is "Other", last', () => {
    const impact = compareHouseholds(
      BASELINE_RESULT,
      REFORM_RESULT_WITH_REMAINDER,
      HOUSEHOLD_YEAR,
      'us'
    );

    expect(rowsOf(impact)).toEqual([
      ['Child Tax Credit', 4400, 5400, 1000],
      ['Other', null, null, 40],
    ]);
  });

  test('given a tax rise and a benefit cut then both read as losses', () => {
    const impact = compareHouseholds(BASELINE_RESULT, REFORM_RESULT_LOSS, HOUSEHOLD_YEAR, 'us');

    expect(impact.netIncome.change).toBe(-900);
    expect(rowsOf(impact)).toEqual([
      ['State income tax', 2500, 3100, -600],
      ['SNAP', 1200, 900, -300],
    ]);
  });

  test('given the same result twice then nothing changes', () => {
    const impact = compareHouseholds(BASELINE_RESULT, BASELINE_RESULT, HOUSEHOLD_YEAR, 'us');

    expect(impact.netIncome.change).toBe(0);
    expect(impact.changes).toEqual([]);
  });

  test('given a result without net income then the comparison fails, not reads as no change', () => {
    const missing = householdResult({ netIncome: 0, incomeTax: 3000, stateIncomeTax: 2500 });
    delete (missing.households as Record<string, Record<string, unknown>>)['your household']
      .household_net_income;

    expect(() => compareHouseholds(BASELINE_RESULT, missing, HOUSEHOLD_YEAR, 'us')).toThrow(
      `The result has no net income for ${HOUSEHOLD_YEAR}.`
    );
    expect(() => compareHouseholds(missing, BASELINE_RESULT, HOUSEHOLD_YEAR, 'us')).toThrow();
  });

  test('given a country without household result rows then the comparison fails, not reads as the US', () => {
    expect(() =>
      compareHouseholds(
        BASELINE_RESULT,
        REFORM_RESULT,
        HOUSEHOLD_YEAR,
        COUNTRY_WITHOUT_HOUSEHOLD_RESULT_ROWS
      )
    ).toThrow(`Household results are not available for ${COUNTRY_WITHOUT_HOUSEHOLD_RESULT_ROWS}.`);
  });
});

describe('compareHouseholds for the UK', () => {
  test('given an Income Tax cut then Income Tax is the one row', () => {
    const impact = compareHouseholds(UK_BASELINE_RESULT, UK_REFORM_RESULT, HOUSEHOLD_YEAR, 'uk');

    expect(impact.netIncome).toEqual({ baseline: 24939.55, reform: 25439.55, change: 500 });
    expect(impact.changes).toEqual([
      {
        id: 'income_tax',
        label: 'Income Tax',
        variable: 'income_tax',
        baseline: 3486,
        reform: 2986,
        effect: 500,
      },
    ]);
  });

  test('given a tax and a benefit that both rise then the tax lowers net income and the benefit raises it', () => {
    const impact = compareHouseholds(
      UK_PARENT_RESULT,
      UK_PARENT_HIGHER_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'uk'
    );

    expect(Math.round(impact.netIncome.change)).toBe(-103);
    expect(rowsOf(impact)).toEqual([
      ['Income Tax', 2286, 2515, -229],
      ['Universal Credit', 13372, 13498, 126],
    ]);
  });

  test('given more Universal Credit and Council Tax Reduction then each is one row, and no row totals them', () => {
    const impact = compareHouseholds(
      UK_FAMILY_BASELINE_RESULT,
      UK_FAMILY_REFORM_RESULT,
      HOUSEHOLD_YEAR,
      'uk'
    );

    expect(impact.netIncome.change).toBeCloseTo(900);
    // The gross Council Tax bill does not move, so no "Other" makes up a double count.
    expect(rowsOf(impact)).toEqual([
      ['Universal Credit', 19911, 20511, 600],
      ['Council Tax Reduction', 0, 300, 300],
    ]);
  });

  test('given an abolished council tax then the tax and its reduction both go to zero', () => {
    const impact = compareHouseholds(
      MERTON_PARENT_RESULT,
      MERTON_PARENT_WITHOUT_COUNCIL_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'uk'
    );

    expect(rowsOf(impact)).toEqual([
      ['Council Tax', 1800, 0, 1800],
      ['Council Tax Reduction', 53, 0, -53],
    ]);
  });

  test('given an abolished council tax and a new basic income then only the basic income is in other benefits', () => {
    const impact = compareHouseholds(
      GLASGOW_PENSIONER_RESULT,
      GLASGOW_PENSIONER_WITHOUT_COUNCIL_TAX_WITH_BASIC_INCOME_RESULT,
      HOUSEHOLD_YEAR,
      'uk'
    );

    expect(rowsOf(impact)).toEqual([
      ['Council Tax', 1500, 0, 1500],
      ['Council Tax Reduction', 1500, 0, -1500],
      ['Other benefits', 373, 893, 520],
    ]);
  });

  test('given a land value tax in place of council tax then only the land value tax is in "Other"', () => {
    const impact = compareHouseholds(
      GLASGOW_PENSIONER_RESULT,
      GLASGOW_PENSIONER_WITH_LAND_VALUE_TAX_FOR_COUNCIL_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'uk'
    );

    expect(rowsOf(impact)).toEqual([
      ['Council Tax', 1500, 0, 1500],
      ['Council Tax Reduction', 1500, 0, -1500],
      ['Other', null, null, -660],
    ]);
  });

  test('given an abolished council tax and the surcharge that goes with it then only the surcharge is in "Other"', () => {
    const impact = compareHouseholds(
      HIGH_VALUE_HOME_OWNER_RESULT,
      HIGH_VALUE_HOME_OWNER_WITHOUT_COUNCIL_TAX_RESULT,
      HOUSEHOLD_YEAR,
      'uk'
    );

    expect(rowsOf(impact)).toEqual([
      ['Council Tax', 3800, 0, 3800],
      ['Other', null, null, 3500],
    ]);
  });

  test('given lower benefits while council tax stays then the reduction stays', () => {
    const impact = compareHouseholds(
      GLASGOW_PENSIONER_RESULT,
      GLASGOW_PENSIONER_WITH_LOWER_BENEFITS_RESULT,
      HOUSEHOLD_YEAR,
      'uk'
    );

    // The model takes the 5% off the total, not off each benefit, so no one benefit has it.
    expect(rowsOf(impact)).toEqual([['Other benefits', 373, -339, -712]]);
  });

  test('given a benefit unit total then it is read from the benefit units', () => {
    expect(
      readHouseholdTotal(UK_FAMILY_BASELINE_RESULT, 'benunits', 'universal_credit', HOUSEHOLD_YEAR)
    ).toBe(19911.06);
  });
});

describe('runFlagshipHouseholdPayload for the UK', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateHousehold.mockResolvedValue({ result: { household_id: CREATED_HOUSEHOLD_ID } });
    mockFetchHouseholdCalculation.mockImplementation(
      async (_country: string, _household: string, policyId: string) =>
        policyId === BASELINE_POLICY_ID ? UK_BASELINE_RESULT : UK_REFORM_RESULT
    );
  });

  test('given a UK household then it is calculated by the UK API, with UK lines', async () => {
    const payload = Household.starter('uk', HOUSEHOLD_YEAR).toV1CreationPayload();

    const run = await runFlagshipHouseholdPayload({
      year: HOUSEHOLD_YEAR,
      payload,
      baselinePolicyId: BASELINE_POLICY_ID,
      reformPolicyId: REFORM_POLICY_ID,
    });

    expect(mockCreateHousehold).toHaveBeenCalledWith(payload);
    expect(mockFetchHouseholdCalculation.mock.calls).toEqual([
      ['uk', String(CREATED_HOUSEHOLD_ID), BASELINE_POLICY_ID],
      ['uk', String(CREATED_HOUSEHOLD_ID), REFORM_POLICY_ID],
    ]);
    expect(run.netIncome.change).toBe(500);
    expect(run.changes.map((line) => line.label)).toEqual(['Income Tax']);
  });
});

describe('runFlagshipHouseholdPayload', () => {
  const runArgs = {
    year: HOUSEHOLD_YEAR,
    payload: US_COUPLE_WITH_CHILDREN_PAYLOAD,
    baselinePolicyId: BASELINE_POLICY_ID,
    reformPolicyId: REFORM_POLICY_ID,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockCalculationProvenance.mockReset();
    mockCreateHousehold.mockResolvedValue({ result: { household_id: CREATED_HOUSEHOLD_ID } });
    mockFetchHouseholdCalculation.mockImplementation(
      async (_country: string, _household: string, policyId: string) =>
        policyId === BASELINE_POLICY_ID ? BASELINE_RESULT : REFORM_RESULT
    );
  });

  test('given a household then it is created once and calculated under both policies', async () => {
    const run = await runFlagshipHouseholdPayload(runArgs);

    expect(mockCreateHousehold).toHaveBeenCalledWith(US_COUPLE_WITH_CHILDREN_PAYLOAD);
    expect(mockFetchHouseholdCalculation.mock.calls).toEqual([
      ['us', String(CREATED_HOUSEHOLD_ID), BASELINE_POLICY_ID],
      ['us', String(CREATED_HOUSEHOLD_ID), REFORM_POLICY_ID],
    ]);
    expect(run.householdId).toBe(String(CREATED_HOUSEHOLD_ID));
    expect(run.netIncome.change).toBe(1000);
    // Each calculated household is kept for the v2 breakdowns.
    expect(run.baseline).toBe(BASELINE_RESULT);
    expect(run.reform).toBe(REFORM_RESULT);
  });

  test('given the same policy as baseline and reform then it is calculated once', async () => {
    const run = await runFlagshipHouseholdPayload({
      ...runArgs,
      reformPolicyId: BASELINE_POLICY_ID,
    });

    expect(mockFetchHouseholdCalculation).toHaveBeenCalledTimes(1);
    expect(run.netIncome.change).toBe(0);
  });

  test('given each response names its .py bundle and SPM provenance then the run keeps them per policy', async () => {
    mockCalculationProvenance.mockImplementation(
      (_country: string, _household: string, policyId: string) => ({
        policyengine_bundle:
          policyId === BASELINE_POLICY_ID ? BASELINE_RUN_BUNDLE : REFORM_RUN_BUNDLE,
        spm_config: NATIONAL_SPM_CONFIG,
        spm_provenance: SPM_RECEIPT,
      })
    );

    const run = await runFlagshipHouseholdPayload(runArgs);

    expect(run.provenance).toEqual({
      baseline: {
        policyengineBundle: BASELINE_RUN_BUNDLE,
        spmConfig: NATIONAL_SPM_CONFIG,
        spmProvenance: SPM_RECEIPT,
      },
      reform: {
        policyengineBundle: REFORM_RUN_BUNDLE,
        spmConfig: NATIONAL_SPM_CONFIG,
        spmProvenance: SPM_RECEIPT,
      },
    });
  });

  test('given one calculation for both policies then the reform reads its provenance', async () => {
    mockCalculationProvenance.mockReturnValue({ policyengine_bundle: BASELINE_RUN_BUNDLE });

    const run = await runFlagshipHouseholdPayload({
      ...runArgs,
      reformPolicyId: BASELINE_POLICY_ID,
    });

    expect(run.provenance.reform).toEqual(run.provenance.baseline);
    expect(run.provenance.reform.policyengineBundle).toEqual(BASELINE_RUN_BUNDLE);
  });

  test('given responses without a bundle or SPM provenance then the run says none, not a guess', async () => {
    const run = await runFlagshipHouseholdPayload(runArgs);

    expect(run.provenance.baseline).toEqual({ policyengineBundle: null });
    expect(run.provenance.reform).toEqual({ policyengineBundle: null });
  });

  test('given a calculation failure then the run fails with it', async () => {
    mockFetchHouseholdCalculation.mockRejectedValue(new Error('Household calculation failed'));

    await expect(runFlagshipHouseholdPayload(runArgs)).rejects.toThrow(
      'Household calculation failed'
    );
  });

  test('given a timeout or a network failure then the run fails in plain words', async () => {
    mockFetchHouseholdCalculation.mockRejectedValue(
      new Error('Household calculation timed out after 50 seconds (client-side timeout)')
    );
    await expect(runFlagshipHouseholdPayload(runArgs)).rejects.toThrow(
      'The calculation took too long.'
    );

    mockCreateHousehold.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(runFlagshipHouseholdPayload(runArgs)).rejects.toThrow(
      'Could not reach PolicyEngine. Check your connection.'
    );
  });
});

describe('plainHouseholdError', () => {
  test('given an API error then its own message is kept', () => {
    const error = new Error('Invalid state_name');

    expect(plainHouseholdError(error)).toBe(error);
  });

  test('given a network failure then the original error is its cause', () => {
    const error = new TypeError('Load failed');

    expect(plainHouseholdError(error).cause).toBe(error);
  });
});
