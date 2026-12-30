import type { V2EconomyReportItem } from '@/api/v2Reports';
import {
  APPROXIMATE_CONSTITUENCY_ROW,
  REPORTED_LOCAL_AUTHORITY_ROW,
} from '@/tests/fixtures/api/localAreaBreakdownMocks';
import {
  V2_REFORM_POLICY_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** The key a UK-wide national report shares with its local-area report. */
export const UK_DATASET_INDEPENDENT_KEY =
  '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';

export const UK_NATIONAL_REPORT_ID = '0c1d2e3f-4a5b-4c6d-8e7f-8a9b0c1d2e3f';
export const UK_NATIONAL_RUN_ID = '1d2e3f4a-5b6c-4d7e-9f8a-9b0c1d2e3f4a';
export const UK_LOCAL_AREA_REPORT_ID = '2e3f4a5b-6c7d-4e8f-a09b-0c1d2e3f4a5b';
export const UK_LOCAL_AREA_RUN_ID = '3f4a5b6c-7d8e-4f9a-b1ac-1d2e3f4a5b6c';
/** A local-area report of the same comparison on a later data release. */
export const NEWER_UK_LOCAL_AREA_REPORT_ID = '6c7d8e9f-0a1b-4c2d-a4df-4a5b6c7d8e9f';
export const UK_BUDGET_WINDOW_REPORT_ID = '4a5b6c7d-8e9f-4a0b-82bd-2e3f4a5b6c7d';
export const UK_REPORT_DYNAMIC_ID = '5b6c7d8e-9f0a-4b1c-93ce-3f4a5b6c7d8e';

/** The UK datasets on .py 6.17.1: the national file and the one local areas use. */
export const UK_NATIONAL_DATASET = 'microcosm_uk_2024_25';
export const UK_LOCAL_AREA_DATASET = 'microcosm_uk_2024_25_dense';

export const UK_REPORT_REGION = 'uk';
export const WALES_REPORT_REGION = 'country/wales';
export const UK_REPORT_YEAR = 2026;

/** The versions API v2 runs now, which the UK reports' runs used. */
export const UK_CURRENT_VERSIONS = {
  country_package_version: '2.62.0',
  policyengine_version: '6.17.1',
};

/** The withheld areas a local-area result lists. */
export const WITHHELD_CONSTITUENCY_CODES = ['E14001063', 'W07000081'];
export const WITHHELD_LOCAL_AUTHORITY_CODES = ['E06000053'];

/** A local-area report's result: an economy result with both area lists and their withheld codes. */
export const LOCAL_AREA_REPORT_RESULT = {
  ...createMockSocietyWideOutput(),
  model_version: '2.62.0',
  data_version: 'microcosm-uk-2024-25-dense-20261107T173210Z-38605444',
  constituency_impact: [APPROXIMATE_CONSTITUENCY_ROW],
  local_authority_impact: [REPORTED_LOCAL_AUTHORITY_ROW],
  constituency_withheld_codes: WITHHELD_CONSTITUENCY_CODES,
  local_authority_withheld_codes: WITHHELD_LOCAL_AUTHORITY_CODES,
} as unknown as V2EconomyReportItem['result'];

/** A local-area result whose areas disclosure control all withheld. */
export const ALL_WITHHELD_LOCAL_AREA_RESULT = {
  ...createMockSocietyWideOutput(),
  constituency_impact: [],
  local_authority_impact: [],
  constituency_withheld_codes: WITHHELD_CONSTITUENCY_CODES,
  local_authority_withheld_codes: WITHHELD_LOCAL_AUTHORITY_CODES,
} as unknown as V2EconomyReportItem['result'];

/** A national result on the local-area release: no area lists. */
export const NATIONAL_REPORT_RESULT = {
  ...createMockSocietyWideOutput(),
  constituency_impact: null,
  local_authority_impact: null,
} as unknown as V2EconomyReportItem['result'];

/** A UK-wide national report whose run succeeded on the current versions. */
export function ukNationalReport(
  overrides: Partial<V2EconomyReportItem> = {}
): V2EconomyReportItem {
  return v2EconomyReport({
    id: UK_NATIONAL_REPORT_ID,
    country_id: 'uk',
    region_code: UK_REPORT_REGION,
    year: UK_REPORT_YEAR,
    dataset_name: UK_NATIONAL_DATASET,
    data_source: null,
    dataset_independent_key: UK_DATASET_INDEPENDENT_KEY,
    current_versions: { ...UK_CURRENT_VERSIONS },
    baseline_simulation: v2Simulation(),
    reform_simulation: v2Simulation({ policy_id: V2_REFORM_POLICY_ID }),
    run: v2EconomyRun({ id: UK_NATIONAL_RUN_ID, ...UK_CURRENT_VERSIONS }),
    result: NATIONAL_REPORT_RESULT,
    ...overrides,
  });
}

/** Its local-area report, whose run succeeded on the same versions. */
export function ukLocalAreaReport(
  overrides: Partial<V2EconomyReportItem> = {}
): V2EconomyReportItem {
  return ukNationalReport({
    id: UK_LOCAL_AREA_REPORT_ID,
    dataset_name: UK_LOCAL_AREA_DATASET,
    data_source: 'local_area_dataset',
    run: v2EconomyRun({ id: UK_LOCAL_AREA_RUN_ID, ...UK_CURRENT_VERSIONS }),
    result: LOCAL_AREA_REPORT_RESULT,
    ...overrides,
  });
}

/**
 * API v2's 422 when the release routes local areas to no dataset of their
 * own: the simulation service's code and reason, as API v2 words them.
 */
export const NO_LOCAL_AREA_DATASET_MESSAGE =
  'The simulation service cannot run this request (no_local_area_dataset): This release calculates local areas in national reports.';

/** Another 422 from the same route. */
export const OTHER_REFUSAL_MESSAGE =
  'The simulation service cannot run this request: No region country/atlantis in this catalog.';
