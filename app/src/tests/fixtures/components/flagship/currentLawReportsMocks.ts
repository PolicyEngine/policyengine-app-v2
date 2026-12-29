import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_SIMULATION_ID,
  V2_REPORT_RUN_ID,
  V2_SAVED_BASELINE_POLICY_ID,
  V2_SECOND_YEAR_REPORT_ID,
  v2EconomyReport,
  v2ItemEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  householdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';

/** The user-report associations of the reports that name no saved reform. */
export const CURRENT_LAW_ASSOCIATION_IDS = {
  SOCIETY_WIDE: '61616161-6161-4616-8616-616161616161',
  HOUSEHOLD: '62626262-6262-4626-8626-626262626262',
  DELETED_REFORM: '63636363-6363-4636-8636-636363636363',
} as const;

/** What the "Current law" row and its list say. */
export const CURRENT_LAW_TEXT = {
  NAME: 'Current law',
  LIST: 'Reports',
  REFORM_NOT_SAVED: 'Its reform is no longer saved',
} as const;

/** A saved society-wide report of current law alone, the newest of the three, which Your library leaves out. */
export const CURRENT_LAW_RECORD: FlagshipReportRecord = {
  id: CURRENT_LAW_ASSOCIATION_IDS.SOCIETY_WIDE,
  countryId: 'us',
  apiReportId: null,
  reportId: V2_ECONOMY_REPORT_ID,
  reportRunId: V2_REPORT_RUN_ID,
  title: 'Current law in 2026',
  sourceNote: null,
  createdAt: '2026-12-27T12:00:00Z',
  reformId: null,
};

/** A saved household report of current law alone. */
export const CURRENT_LAW_HOUSEHOLD_RECORD: FlagshipReportRecord = {
  ...CURRENT_LAW_RECORD,
  id: CURRENT_LAW_ASSOCIATION_IDS.HOUSEHOLD,
  reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
  reportRunId: V2_HOUSEHOLD_REPORT_IDS.RUN,
  title: 'Our family',
  createdAt: '2026-12-26T12:00:00Z',
};

/** A saved report with a reform, whose saved reform was deleted: its association names none. */
export const DELETED_REFORM_RECORD: FlagshipReportRecord = {
  ...CURRENT_LAW_RECORD,
  id: CURRENT_LAW_ASSOCIATION_IDS.DELETED_REFORM,
  reportId: V2_SECOND_YEAR_REPORT_ID,
  title: 'Bigger CTC',
  createdAt: '2026-12-25T12:00:00Z',
};

/** The society-wide report of current law alone: neither side names a policy. */
export const currentLawReport = (overrides: Partial<V2EconomyReportItem> = {}) =>
  v2EconomyReport({
    baseline_simulation: v2Simulation(),
    reform_simulation: v2Simulation({ id: V2_REFORM_SIMULATION_ID }),
    ...overrides,
  });

/** A household report on one saved reform's policy, with nothing to compare it with. */
export function onePolicyHouseholdReport() {
  const report = householdReportItem('succeeded', { reform: false });
  return {
    ...report,
    baseline_simulation: v2Simulation({
      ...report.baseline_simulation,
      policy_id: V2_SAVED_BASELINE_POLICY_ID,
    }),
  };
}

/** API v2's answers to the reads of the three reports, each at its association's run. */
export const currentLawReportRoutes = () => ({
  [`/v2/reports/${V2_ECONOMY_REPORT_ID}`]: () => jsonResponse(v2ItemEnvelope(currentLawReport())),
  [`/v2/reports/${V2_HOUSEHOLD_REPORT_IDS.REPORT}`]: () =>
    jsonResponse(v2ItemEnvelope(householdReportItem('succeeded', { reform: false }))),
  [`/v2/reports/${V2_SECOND_YEAR_REPORT_ID}`]: () =>
    jsonResponse(v2ItemEnvelope(v2EconomyReport({ id: V2_SECOND_YEAR_REPORT_ID, year: 2027 }))),
});
