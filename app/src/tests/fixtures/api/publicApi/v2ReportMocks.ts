import type {
  V2BudgetWindowReportItem,
  V2BudgetWindowRun,
  V2BudgetWindowYear,
  V2EconomyReportItem,
  V2EconomyReportRun,
  V2ReportSimulation,
} from '@/api/v2Reports';
import { LIST_SHAPE_CONSTITUENCY_IMPACT } from '@/tests/fixtures/adapters/societyWideOutputNormalizerMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** An API v2 economy report, run for 2026 in California. */
export const V2_ECONOMY_REPORT_ID = '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
/** The budget window of the same comparison, 2026 to 2028. */
export const V2_BUDGET_WINDOW_REPORT_ID = '7a2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e';
/** Another economy report of the same comparison, for 2027. */
export const V2_SECOND_YEAR_REPORT_ID = '8b3d4e5f-6a7b-4c8d-ae9f-1a2b3c4d5e6f';
/** The v2 policy the report's reform simulation runs. */
export const V2_REFORM_POLICY_ID = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
/** A saved reform's v2 policy, run as a baseline in place of current law. */
export const V2_SAVED_BASELINE_POLICY_ID = '2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a';
export const V2_BASELINE_SIMULATION_ID = '3e4f5a6b-7c8d-4e9f-a0b1-2c3d4e5f6a7b';
export const V2_REFORM_SIMULATION_ID = '4f5a6b7c-8d9e-4fa0-b1c2-3d4e5f6a7b8c';
export const V2_REPORT_RUN_ID = '5a6b7c8d-9e0f-4a1b-82c3-4d5e6f7a8b9c';
/** Another run of the same economy report: a later one, or one another reader started. */
export const V2_OTHER_REPORT_RUN_ID = '5b7c8d9e-0f1a-4b2c-93d4-5e6f7a8b9c0d';
export const V2_BUDGET_WINDOW_RUN_ID = '6b7c8d9e-0f1a-4b2c-93d4-5e6f7a8b9c0d';
/** The simulation runs the report's run compared. */
export const V2_BASELINE_SIMULATION_RUN_ID = '0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d';
export const V2_REFORM_SIMULATION_RUN_ID = '0b1c2d3e-4f5a-4b6c-9d8e-9f0a1b2c3d4e';
/** The .py version the report ran on. */
export const V2_POLICYENGINE_VERSION = '4.18.11';
/** The country package version the report ran on. */
export const V2_COUNTRY_PACKAGE_VERSION = '1.420.0';
/** A v1 report output's number, as a numbered link names it. */
export const V2_LEGACY_REPORT_NUMBER = 9001;
export const V2_REPORT_REGION = 'state/ca';
export const V2_REPORT_YEAR = 2026;
export const V2_CREATED_AT = '2026-10-29T12:00:00Z';

const VERSIONS = {
  country_package_version: V2_COUNTRY_PACKAGE_VERSION,
  policyengine_version: V2_POLICYENGINE_VERSION,
};

export function v2Simulation(overrides: Partial<V2ReportSimulation> = {}): V2ReportSimulation {
  return {
    id: V2_BASELINE_SIMULATION_ID,
    policy_id: null,
    dynamic_id: null,
    ...overrides,
  };
}

export function v2EconomyRun(overrides: Partial<V2EconomyReportRun> = {}): V2EconomyReportRun {
  return {
    id: V2_REPORT_RUN_ID,
    status: 'succeeded',
    ...VERSIONS,
    baseline_simulation_run_id: V2_BASELINE_SIMULATION_RUN_ID,
    reform_simulation_run_id: V2_REFORM_SIMULATION_RUN_ID,
    error_message: null,
    created_at: V2_CREATED_AT,
    started_at: V2_CREATED_AT,
    completed_at: V2_CREATED_AT,
    ...overrides,
  };
}

/** An economy report whose run succeeded, with its result. */
export function v2EconomyReport(overrides: Partial<V2EconomyReportItem> = {}): V2EconomyReportItem {
  return {
    id: V2_ECONOMY_REPORT_ID,
    country_id: 'us',
    kind: 'economy',
    label: null,
    description: null,
    dataset_independent_key: null,
    year: V2_REPORT_YEAR,
    region_code: V2_REPORT_REGION,
    dataset_name: null,
    data_source: null,
    options: {},
    created_at: V2_CREATED_AT,
    current_versions: { ...VERSIONS },
    baseline_simulation: v2Simulation(),
    reform_simulation: v2Simulation({
      id: V2_REFORM_SIMULATION_ID,
      policy_id: V2_REFORM_POLICY_ID,
    }),
    status: 'succeeded',
    run: v2EconomyRun(),
    result: createMockSocietyWideOutput() as unknown as V2EconomyReportItem['result'],
    cliffs: null,
    ...overrides,
  };
}

export function v2DuplicateConstituencyReport(): V2EconomyReportItem {
  const [first, second] = LIST_SHAPE_CONSTITUENCY_IMPACT;
  return v2EconomyReport({
    country_id: 'uk',
    region_code: 'uk',
    result: {
      ...createMockSocietyWideOutput(),
      constituency_impact: [first, { ...second, constituency_code: first.constituency_code }],
    } as unknown as V2EconomyReportItem['result'],
  });
}

/** The same report while its run calculates. */
export function v2RunningEconomyReport(
  overrides: Partial<V2EconomyReportItem> = {}
): V2EconomyReportItem {
  return v2EconomyReport({
    status: 'running',
    run: v2EconomyRun({ status: 'running', completed_at: null }),
    result: null,
    ...overrides,
  });
}

/** One year of a budget window's run. */
export function v2BudgetWindowYear(
  year: number,
  overrides: Partial<V2BudgetWindowYear> = {}
): V2BudgetWindowYear {
  return {
    id: `0c${String(year).padStart(6, '0')}-0000-4000-8000-000000000000`,
    year,
    status: 'succeeded',
    ...VERSIONS,
    baseline_simulation_run_id: V2_BASELINE_SIMULATION_RUN_ID,
    reform_simulation_run_id: V2_REFORM_SIMULATION_RUN_ID,
    error_message: null,
    created_at: V2_CREATED_AT,
    started_at: V2_CREATED_AT,
    completed_at: V2_CREATED_AT,
    ...overrides,
  };
}

export function v2BudgetWindowRun(overrides: Partial<V2BudgetWindowRun> = {}): V2BudgetWindowRun {
  return {
    id: V2_BUDGET_WINDOW_RUN_ID,
    status: 'running',
    recalculate: false,
    ...VERSIONS,
    error_message: null,
    created_at: V2_CREATED_AT,
    started_at: V2_CREATED_AT,
    completed_at: null,
    years: [
      v2BudgetWindowYear(2026),
      v2BudgetWindowYear(2027, { status: 'running', completed_at: null }),
      v2BudgetWindowYear(2028, { status: 'pending', started_at: null, completed_at: null }),
    ],
    ...overrides,
  };
}

/** One year of a finished budget window. */
export const v2BudgetWindowYearResult = (year: number, budgetaryImpact: number) => ({
  spm_provenance: null,
  year: String(year),
  taxRevenueImpact: budgetaryImpact,
  federalTaxRevenueImpact: budgetaryImpact,
  stateTaxRevenueImpact: 0,
  benefitSpendingImpact: 0,
  budgetaryImpact,
});

/** A three-year budget window, still calculating. */
export function v2BudgetWindowReport(
  overrides: Partial<V2BudgetWindowReportItem> = {}
): V2BudgetWindowReportItem {
  return {
    kind: 'budget_window',
    id: V2_BUDGET_WINDOW_REPORT_ID,
    country_id: 'us',
    label: null,
    description: null,
    dataset_independent_key: null,
    year: V2_REPORT_YEAR,
    budget_window_size: 3,
    region_code: V2_REPORT_REGION,
    dataset_name: null,
    options: {},
    created_at: V2_CREATED_AT,
    current_versions: { ...VERSIONS },
    baseline_simulation: v2Simulation(),
    reform_simulation: v2Simulation({
      id: V2_REFORM_SIMULATION_ID,
      policy_id: V2_REFORM_POLICY_ID,
    }),
    status: 'running',
    run: v2BudgetWindowRun(),
    result: null,
    ...overrides,
  };
}

/** The same budget window once every year has succeeded. */
export function v2FinishedBudgetWindowReport(): V2BudgetWindowReportItem {
  const annualImpacts = [
    v2BudgetWindowYearResult(2026, -1e9),
    v2BudgetWindowYearResult(2027, -2e9),
    v2BudgetWindowYearResult(2028, -3e9),
  ];
  const { spm_provenance: _provenance, ...totalImpact } = v2BudgetWindowYearResult(0, -6e9);
  return v2BudgetWindowReport({
    status: 'succeeded',
    run: v2BudgetWindowRun({
      status: 'succeeded',
      years: annualImpacts.map((impact) => v2BudgetWindowYear(Number(impact.year))),
      completed_at: V2_CREATED_AT,
    }),
    result: {
      kind: 'budgetWindow',
      startYear: '2026',
      endYear: '2028',
      windowSize: 3,
      annualImpacts,
      totals: { ...totalImpact, year: 'Total' },
    },
  });
}

/** `{status: "ok", message: null, result: {item}}`, as the report routes answer one. */
export const v2ItemEnvelope = (item: unknown) => ({
  status: 'ok',
  message: null,
  result: { item },
});

/** The list routes' envelope. */
export const v2ItemsEnvelope = (items: unknown[]) => ({
  status: 'ok',
  message: null,
  result: { items },
});

/** The v2 error body. */
export const v2ErrorBody = (message: string) => ({ status: 'error', message, result: null });
