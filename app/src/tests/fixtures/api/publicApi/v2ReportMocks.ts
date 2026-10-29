import type {
  V2BudgetWindowReportItem,
  V2BudgetWindowRun,
  V2EconomyReportItem,
  V2EconomyReportRun,
  V2SimulationItem,
} from '@/api/v2Reports';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** A Public API economy report, run for 2026 in California. */
export const V2_ECONOMY_REPORT_ID = '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
/** The budget window of the same comparison, 2026 to 2035. */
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
export const V2_BUDGET_WINDOW_RUN_ID = '6b7c8d9e-0f1a-4b2c-93d4-5e6f7a8b9c0d';
export const V2_MODEL_VERSION_ID = '9e0f1a2b-3c4d-4e5f-a6b7-8c9d0e1f2a3b';
/** The PolicyEngine.py version the report ran on. */
export const V2_POLICYENGINE_VERSION = '4.18.11';
/** The v1 report output the economy report was migrated from. */
export const V2_LEGACY_REPORT_NUMBER = 9001;
export const V2_REPORT_REGION = 'state/ca';
export const V2_REPORT_YEAR = 2026;
export const V2_CREATED_AT = '2026-10-29T12:00:00Z';

export function v2Simulation(overrides: Partial<V2SimulationItem> = {}): V2SimulationItem {
  return {
    id: V2_BASELINE_SIMULATION_ID,
    kind: 'economy',
    country_id: 'us',
    policy_id: null,
    dynamic_id: null,
    region_code: V2_REPORT_REGION,
    dataset_name: null,
    legacy_simulation_id: null,
    created_at: V2_CREATED_AT,
    ...overrides,
  };
}

const simulationRun = (simulationId: string) => ({
  id: `${simulationId.slice(0, 8)}-0000-4000-8000-000000000000`,
  simulation_id: simulationId,
  status: 'succeeded',
  attempt: 1,
  trigger: 'initial',
  error: null,
  dispatched_at: V2_CREATED_AT,
  completed_at: V2_CREATED_AT,
  created_at: V2_CREATED_AT,
});

export function v2EconomyRun(
  overrides: Omit<Partial<V2EconomyReportRun>, 'kind'> = {}
): V2EconomyReportRun {
  return {
    kind: 'economy',
    id: V2_REPORT_RUN_ID,
    report_id: V2_ECONOMY_REPORT_ID,
    trigger: 'initial',
    tax_benefit_model_version_id: V2_MODEL_VERSION_ID,
    policyengine_version: V2_POLICYENGINE_VERSION,
    year: V2_REPORT_YEAR,
    status: 'succeeded',
    stage: null,
    error: null,
    baseline_run: simulationRun(V2_BASELINE_SIMULATION_ID),
    reform_run: simulationRun(V2_REFORM_SIMULATION_ID),
    comparison: {
      status: 'succeeded',
      error: null,
      dispatched_at: V2_CREATED_AT,
      completed_at: V2_CREATED_AT,
    },
    created_at: V2_CREATED_AT,
    ...overrides,
  };
}

/** An economy report whose run succeeded, with its result. */
export function v2EconomyReport(overrides: Partial<V2EconomyReportItem> = {}): V2EconomyReportItem {
  return {
    id: V2_ECONOMY_REPORT_ID,
    country_id: 'us',
    kind: 'economy',
    year: V2_REPORT_YEAR,
    options: {},
    legacy_report_id: null,
    created_at: V2_CREATED_AT,
    baseline_simulation: v2Simulation(),
    reform_simulation: v2Simulation({
      id: V2_REFORM_SIMULATION_ID,
      policy_id: V2_REFORM_POLICY_ID,
    }),
    status: 'succeeded',
    run: v2EconomyRun(),
    result: createMockSocietyWideOutput(),
    ...overrides,
  };
}

/** The same report while its run calculates the simulations. */
export function v2RunningEconomyReport(
  overrides: Partial<V2EconomyReportItem> = {}
): V2EconomyReportItem {
  return v2EconomyReport({
    status: 'running',
    run: v2EconomyRun({ status: 'running', stage: 'simulating' }),
    result: null,
    ...overrides,
  });
}

export function v2BudgetWindowRun(overrides: Partial<V2BudgetWindowRun> = {}): V2BudgetWindowRun {
  return {
    kind: 'budget_window',
    id: V2_BUDGET_WINDOW_RUN_ID,
    report_id: V2_BUDGET_WINDOW_REPORT_ID,
    trigger: 'initial',
    tax_benefit_model_version_id: V2_MODEL_VERSION_ID,
    policyengine_version: V2_POLICYENGINE_VERSION,
    force: false,
    max_concurrent_years: 4,
    status: 'running',
    error: null,
    progress: 30,
    years: [
      { year: 2026, status: 'succeeded', stage: null, error: null, report_run_id: null },
      { year: 2027, status: 'running', stage: 'simulating', error: null, report_run_id: null },
      { year: 2028, status: 'pending', stage: 'queued', error: null, report_run_id: null },
    ],
    created_at: V2_CREATED_AT,
    completed_at: null,
    ...overrides,
  };
}

/** One year of a finished budget window. */
export const v2BudgetWindowYearResult = (year: number, budgetaryImpact: number) => ({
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
    start_year: V2_REPORT_YEAR,
    window_size: 3,
    options: {},
    created_at: V2_CREATED_AT,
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
  return v2BudgetWindowReport({
    status: 'succeeded',
    run: v2BudgetWindowRun({
      status: 'succeeded',
      progress: 100,
      years: annualImpacts.map((impact) => ({
        year: Number(impact.year),
        status: 'succeeded',
        stage: null,
        error: null,
        report_run_id: null,
      })),
      completed_at: V2_CREATED_AT,
    }),
    result: {
      kind: 'budgetWindow',
      startYear: '2026',
      endYear: '2028',
      windowSize: 3,
      annualImpacts,
      totals: { ...v2BudgetWindowYearResult(0, -6e9), year: 'Total' },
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
