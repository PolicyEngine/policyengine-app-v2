import type { components } from '@/api/publicApi/schema';
import { v2FinishedBudgetWindowReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

type Schemas = components['schemas'];

/** The versions API v2 runs now in these fixtures. */
export const CURRENT_POLICYENGINE_VERSION = '4.20.0';
export const CURRENT_COUNTRY_PACKAGE_VERSION = '1.410.0';
/** The versions of a run calculated before the current release. */
export const OLDER_POLICYENGINE_VERSION = '4.18.11';
export const OLDER_COUNTRY_PACKAGE_VERSION = '1.400.2';

export const RERUN_REPORT_ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
export const RERUN_BUDGET_WINDOW_REPORT_ID = '1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e';
/** The run the reader's page shows, on the older versions. */
export const SHOWN_RUN_ID = '2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f';
/** A run on the current versions, started by someone else or by a re-run. */
export const CURRENT_RUN_ID = '3d4e5f6a-7b8c-4d9e-8f0a-2b3c4d5e6f7a';
export const FAILED_RUN_ID = '4e5f6a7b-8c9d-4e0f-9a1b-3c4d5e6f7a8b';
export const SHOWN_WINDOW_RUN_ID = '5f6a7b8c-9d0e-4f1a-8b2c-4d5e6f7a8b9c';
export const CURRENT_WINDOW_RUN_ID = '6a7b8c9d-0e1f-4a2b-9c3d-5e6f7a8b9c0d';
const SIMULATION_RUN_ID = '7b8c9d0e-1f2a-4b3c-8d4e-6f7a8b9c0d1e';

/** Midday UTC, so the date reads the same in any time zone. */
export const OLDER_RUN_CREATED_AT = '2026-11-12T12:00:00Z';
export const CURRENT_RUN_CREATED_AT = '2026-11-26T12:00:00Z';

export function currentVersions(): Schemas['PackageVersionsItem'] {
  return {
    country_package_version: CURRENT_COUNTRY_PACKAGE_VERSION,
    policyengine_version: CURRENT_POLICYENGINE_VERSION,
  };
}

/** A report run, by default the shown one: succeeded on the older versions. */
export function reportRunItem(
  overrides: Partial<Schemas['ReportRunItem']> = {}
): Schemas['ReportRunItem'] {
  return {
    id: SHOWN_RUN_ID,
    status: 'succeeded',
    country_package_version: OLDER_COUNTRY_PACKAGE_VERSION,
    policyengine_version: OLDER_POLICYENGINE_VERSION,
    baseline_simulation_run_id: SIMULATION_RUN_ID,
    reform_simulation_run_id: SIMULATION_RUN_ID,
    error_message: null,
    created_at: OLDER_RUN_CREATED_AT,
    started_at: OLDER_RUN_CREATED_AT,
    completed_at: OLDER_RUN_CREATED_AT,
    ...overrides,
  };
}

/** A report run on the current versions. */
export function currentReportRunItem(
  overrides: Partial<Schemas['ReportRunItem']> = {}
): Schemas['ReportRunItem'] {
  return reportRunItem({
    id: CURRENT_RUN_ID,
    country_package_version: CURRENT_COUNTRY_PACKAGE_VERSION,
    policyengine_version: CURRENT_POLICYENGINE_VERSION,
    created_at: CURRENT_RUN_CREATED_AT,
    started_at: CURRENT_RUN_CREATED_AT,
    completed_at: CURRENT_RUN_CREATED_AT,
    ...overrides,
  });
}

/** A budget-window run, by default the shown one: succeeded on the older versions. */
export function budgetWindowRunItem(
  overrides: Partial<Schemas['BudgetWindowRunItem']> = {}
): Schemas['BudgetWindowRunItem'] {
  return {
    id: SHOWN_WINDOW_RUN_ID,
    status: 'succeeded',
    recalculate: false,
    country_package_version: OLDER_COUNTRY_PACKAGE_VERSION,
    policyengine_version: OLDER_POLICYENGINE_VERSION,
    error_message: null,
    created_at: OLDER_RUN_CREATED_AT,
    started_at: OLDER_RUN_CREATED_AT,
    completed_at: OLDER_RUN_CREATED_AT,
    years: [],
    ...overrides,
  };
}

/** An economy report's runs, newest first, beside the current versions. */
export function reportRunList(
  runs: Schemas['ReportRunItem'][],
  reportId = RERUN_REPORT_ID
): Schemas['ReportRunListResult'] {
  return { report_id: reportId, kind: 'economy', items: runs, current_versions: currentVersions() };
}

/** A budget window's runs, newest first, beside the current versions. */
export function budgetWindowRunList(
  runs: Schemas['BudgetWindowRunItem'][],
  reportId = RERUN_BUDGET_WINDOW_REPORT_ID
): Schemas['BudgetWindowRunListResult'] {
  return {
    report_id: reportId,
    kind: 'budget_window',
    items: runs,
    current_versions: currentVersions(),
  };
}

const RERUN_REFORM_POLICY_ID = '8c9d0e1f-2a3b-4c4d-9e5f-7a8b9c0d1e2f';
const reportSimulation = (simulationId: string, policyId: string | null) => ({
  id: simulationId,
  policy_id: policyId,
  dynamic_id: null,
});

/** An economy report as API v2 answers it, by default with its shown run pending. */
export function rerunEconomyReport(
  overrides: Partial<Schemas['ReportItem']> = {}
): Schemas['ReportItem'] {
  const run = overrides.run === undefined ? reportRunItem({ status: 'pending' }) : overrides.run;
  return {
    id: RERUN_REPORT_ID,
    country_id: 'us',
    label: null,
    description: null,
    dataset_independent_key: null,
    year: 2026,
    baseline_simulation: reportSimulation('9d0e1f2a-3b4c-4d5e-8f6a-8b9c0d1e2f3a', null),
    reform_simulation: reportSimulation(
      'ae1f2a3b-4c5d-4e6f-9a7b-9c0d1e2f3a4b',
      RERUN_REFORM_POLICY_ID
    ),
    options: {},
    created_at: OLDER_RUN_CREATED_AT,
    current_versions: currentVersions(),
    kind: 'economy',
    region_code: 'us',
    dataset_name: null,
    data_source: null,
    status: run?.status ?? 'not_run',
    result: null,
    cliffs: null,
    ...overrides,
    run,
  };
}

/** A budget-window report as API v2 answers it, by default with its shown run pending. */
export function rerunBudgetWindowReport(
  overrides: Partial<Schemas['BudgetWindowReportItem']> = {}
): Schemas['BudgetWindowReportItem'] {
  const run =
    overrides.run === undefined ? budgetWindowRunItem({ status: 'pending' }) : overrides.run;
  return {
    id: RERUN_BUDGET_WINDOW_REPORT_ID,
    country_id: 'us',
    kind: 'budget_window',
    label: null,
    description: null,
    dataset_independent_key: null,
    year: 2026,
    budget_window_size: 10,
    region_code: 'us',
    dataset_name: null,
    baseline_simulation: reportSimulation('bf2a3b4c-5d6e-4f7a-8b8c-0d1e2f3a4b5c', null),
    reform_simulation: reportSimulation(
      'c03b4c5d-6e7f-4a8b-9c9d-1e2f3a4b5c6d',
      RERUN_REFORM_POLICY_ID
    ),
    options: {},
    created_at: OLDER_RUN_CREATED_AT,
    status: run?.status ?? 'not_run',
    current_versions: currentVersions(),
    result: null,
    ...overrides,
    run,
  };
}

/** An economy report whose run on the current versions succeeded, with its result. */
export function succeededEconomyReport(): Schemas['ReportItem'] {
  return rerunEconomyReport({
    run: currentReportRunItem(),
    result: createMockSocietyWideOutput() as unknown as Schemas['ReportItem']['result'],
  });
}

/** A budget window whose run on the current versions succeeded, with its result. */
export function succeededBudgetWindowReport(): Schemas['BudgetWindowReportItem'] {
  return rerunBudgetWindowReport({
    run: budgetWindowRunItem({
      id: CURRENT_WINDOW_RUN_ID,
      country_package_version: CURRENT_COUNTRY_PACKAGE_VERSION,
      policyengine_version: CURRENT_POLICYENGINE_VERSION,
    }),
    result: v2FinishedBudgetWindowReport().result,
  });
}

/** API v2's success envelope around a result. */
export function resultEnvelope<Result>(result: Result) {
  return { status: 'ok', message: null, result };
}
