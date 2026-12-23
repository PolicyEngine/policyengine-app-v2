import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { V2_DYNAMIC_ID } from '@/tests/fixtures/api/savedDynamicMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { STORED_V2_HOUSEHOLD_ID } from '@/tests/fixtures/models/household/v2DocumentCodecMocks';

/**
 * A household report, saved in the owner's account, that leads on to a
 * society-wide report with the same policies, dynamic and year, with its
 * household on the new report's Household tab.
 */

/** The household report's title, which the society-wide report and a new saved household take. */
export const HOUSEHOLD_REPORT_TITLE = 'Our family under the CTC bill';
/** The household report's source note, which the society-wide report keeps. */
export const HOUSEHOLD_REPORT_SOURCE_NOTE = 'Hand-built draft';
/** The household report's year. */
export const HOUSEHOLD_REPORT_YEAR = 2026;

/** The household report's policies and dynamic on API v2 (`/v2/policies`, `/v2/dynamics`). */
export const HOUSEHOLD_REPORT_POLICY_IDS = {
  REFORM: '1e1e1e1e-1e1e-4e1e-8e1e-1e1e1e1e1e1e',
  COMPARED: '2f2f2f2f-2f2f-4f2f-8f2f-2f2f2f2f2f2f',
} as const;

/** A dynamic other than the report's, for a report whose two sides differ. */
export const OTHER_DYNAMIC_ID = 'e1000000-0000-4000-8000-0000000000ff';

/** The owner's user-policy associations: the report's saved reform and the reform it is compared with. */
export const HOUSEHOLD_REPORT_REFORM_ID = '3a3a3a3a-3a3a-4a3a-8a3a-3a3a3a3a3a3a';
export const HOUSEHOLD_REPORT_BASELINE_REFORM_ID = '4b4b4b4b-4b4b-4b4b-8b4b-4b4b4b4b4b4b';
/** The compared reform's name. */
export const COMPARED_REFORM_LABEL = 'CTC at $2,200';

/** The owner's user-report association for the society-wide report a run answers. */
export const SOCIETY_WIDE_LINKS = {
  /** One the run made. */
  NEW: '5c5c5c5c-5c5c-4c5c-8c5c-5c5c5c5c5c5c',
  /** The owner's own copy of the identical report, which the run found. */
  EXISTING: '6d6d6d6d-6d6d-4d6d-8d6d-6d6d6d6d6d61',
} as const;

/**
 * A run of the found report that its user-report association doesn't store
 * as current: one API v2 started because the stored one failed, say.
 */
export const NOT_CURRENT_RUN_ID = '6e6e6e6e-6e6e-4e6e-8e6e-6e6e6e6e6e61';

/** The owner's saved household naming the household report's stored household. */
export const FOUND_SAVED_HOUSEHOLD_ID = '7e7e7e7e-7e7e-4e7e-8e7e-7e7e7e7e7e71';
/** Its name. */
export const FOUND_SAVED_HOUSEHOLD_NAME = 'Our family';
/** The saved household made for the report when the owner has deleted theirs. */
export const NEW_SAVED_HOUSEHOLD_ID = '8f8f8f8f-8f8f-4f8f-8f8f-8f8f8f8f8f81';

/** The variables the new report's Household tab reads. */
export const HOUSEHOLD_TAB_VARIABLES = ['household_net_income'] as const;

/** What the reform changes: a larger Child Tax Credit. */
export const REFORM_PROVISIONS: RunReportProvision[] = [
  {
    path: 'gov.irs.credits.ctc.amount.base[0].amount',
    breadcrumb: 'IRS → Credits → Child Tax Credit → Base amount',
    unit: 'currency-USD',
    baselineValue: 2000,
    value: 2500,
  },
];

/** The stored household the household report calculates. */
export const HOUSEHOLD_REPORT_HOUSEHOLD_ID = STORED_V2_HOUSEHOLD_ID;

type ReportSides = Pick<
  V2HouseholdReportItem,
  'baseline_simulation' | 'reform_simulation' | 'household_id'
>;

/**
 * The household report's sides: by default, current law against the
 * reform, both with the report's dynamic.
 */
export function householdReportSides({
  comparedPolicyId = null,
  reformPolicyId = HOUSEHOLD_REPORT_POLICY_IDS.REFORM,
  reform = true,
  baselineDynamicId = V2_DYNAMIC_ID,
  reformDynamicId = V2_DYNAMIC_ID,
}: {
  comparedPolicyId?: string | null;
  reformPolicyId?: string | null;
  reform?: boolean;
  baselineDynamicId?: string | null;
  reformDynamicId?: string | null;
} = {}): ReportSides {
  const item = householdReportItem('succeeded', { reform });
  return {
    household_id: HOUSEHOLD_REPORT_HOUSEHOLD_ID,
    baseline_simulation: {
      ...item.baseline_simulation!,
      policy_id: comparedPolicyId,
      dynamic_id: baselineDynamicId,
    },
    reform_simulation: item.reform_simulation
      ? { ...item.reform_simulation, policy_id: reformPolicyId, dynamic_id: reformDynamicId }
      : null,
  };
}

/** What the section says when it offers no run. */
export const NO_RUN_REASONS = {
  NO_REFORM: /has no reform/,
  REFORM_RUNS_CURRENT_LAW: /reform side runs current law/,
  DIFFERENT_DYNAMICS: /different dynamics/,
  NO_CHANGES: /changes no values/,
  POLICY_UNREAD: /could not be read/,
} as const;
