import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import {
  catalogVariablesLoaded,
  clearMetadata,
  fetchMetadataThunk,
  metadataRequest,
  selectV2Catalog,
  selectV2LoadId,
} from '@/reducers/metadataReducer';
import { store } from '@/store';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { REPORT_4332_OUTPUT } from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';

/**
 * Results of reports of current law alone, as API v2 answers them: both
 * sides are the same simulation run, so every change is 0.
 */

/** A result's figures with the baseline's value on both sides, at any depth. */
function withBaselineOnBothSides(figures: unknown): unknown {
  if (!figures || typeof figures !== 'object') {
    return figures;
  }
  if ('baseline' in figures && 'reform' in figures) {
    return { ...figures, reform: figures.baseline };
  }
  return Object.fromEntries(
    Object.entries(figures).map(([name, value]) => [name, withBaselineOnBothSides(value)])
  );
}

/** Each tenth of households, with no change in income. */
const NO_CHANGE_BY_DECILE = Object.fromEntries(
  Array.from({ length: 10 }, (_, index) => [String(index + 1), 0])
);

/** One program's total under current law. */
const programUnderCurrentLaw = (total: number, isTax: boolean) => ({
  baseline: total,
  reform: total,
  difference: 0,
  is_tax: isTax,
});

/** A US nationwide result: two taxes and two benefits. */
export const US_CURRENT_LAW_OUTPUT = {
  ...REPORT_4332_OUTPUT,
  budget: {
    ...REPORT_4332_OUTPUT.budget,
    households: 150_000_000,
    baseline_net_income: 18_000_000_000_000,
    budgetary_impact: 0,
    tax_revenue_impact: 0,
    state_tax_revenue_impact: 0,
    benefit_spending_impact: 0,
  },
  poverty: withBaselineOnBothSides(REPORT_4332_OUTPUT.poverty),
  poverty_by_gender: withBaselineOnBothSides(REPORT_4332_OUTPUT.poverty_by_gender),
  poverty_by_race: withBaselineOnBothSides(REPORT_4332_OUTPUT.poverty_by_race),
  inequality: withBaselineOnBothSides(REPORT_4332_OUTPUT.inequality),
  decile: { average: NO_CHANGE_BY_DECILE, relative: NO_CHANGE_BY_DECILE },
  intra_decile: {
    all: {
      'Gain more than 5%': 0,
      'Gain less than 5%': 0,
      'No change': 1,
      'Lose less than 5%': 0,
      'Lose more than 5%': 0,
    },
    deciles: {
      'Gain more than 5%': Array(10).fill(0),
      'Gain less than 5%': Array(10).fill(0),
      'No change': Array(10).fill(1),
      'Lose less than 5%': Array(10).fill(0),
      'Lose more than 5%': Array(10).fill(0),
    },
  },
  detailed_budget: {
    income_tax: programUnderCurrentLaw(2_301_200_000_000, true),
    employee_payroll_tax: programUnderCurrentLaw(905_400_000_000, true),
    snap: programUnderCurrentLaw(98_700_000_000, false),
    medicare_cost: programUnderCurrentLaw(1_012_300_000_000, false),
  },
} as unknown as SocietyWideReportOutput;

/** A UK result: the tax credits have a row together and a row each, and no race is reported. */
export const UK_CURRENT_LAW_OUTPUT = {
  ...US_CURRENT_LAW_OUTPUT,
  budget: {
    ...US_CURRENT_LAW_OUTPUT.budget,
    households: 32_000_000,
    baseline_net_income: 1_600_000_000_000,
  },
  poverty_by_race: null,
  detailed_budget: {
    income_tax: programUnderCurrentLaw(300_000_000_000, true),
    ni_employer: programUnderCurrentLaw(120_000_000_000, true),
    tax_credits: programUnderCurrentLaw(900_000_000, false),
    working_tax_credit: programUnderCurrentLaw(300_000_000, false),
    child_tax_credit: programUnderCurrentLaw(600_000_000, false),
    state_pension: programUnderCurrentLaw(140_000_000_000, false),
  },
} as unknown as SocietyWideReportOutput;

/** Loads a country's model catalog into the store, with only these variables' names. */
export async function seedVariableLabels(
  countryId: 'us' | 'uk',
  labels: Record<string, string>
): Promise<void> {
  stubPublicApiFetch();
  store.dispatch(clearMetadata());
  await store.dispatch(fetchMetadataThunk(metadataRequest(countryId, 'v2')));
  store.dispatch(
    catalogVariablesLoaded({
      countryId,
      policyengineVersion: selectV2Catalog(store.getState())!.policyengineVersion,
      loadId: selectV2LoadId(store.getState())!,
      variables: Object.fromEntries(
        Object.entries(labels).map(([name, label]) => [name, { name, label }])
      ) as unknown as Parameters<typeof catalogVariablesLoaded>[0]['variables'],
      partParameterValues: {},
    })
  );
}
