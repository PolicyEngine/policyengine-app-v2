import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { TIMESTAMPS } from '@/tests/fixtures/api/v2UserMocks';
import { NEW_DRAFT_HOUSEHOLD } from '@/tests/fixtures/libs/draftReformHouseholdMocks';

/** Whose saved work the session holds: a signed-in account. */
export const HOUSEHOLD_RUN_SCOPE = 'account:auth0|household-run';

/** The household a run saves as a new saved household: its row and its stored household. */
export const NEW_SAVED_HOUSEHOLD_ID = '13131313-1313-4313-8313-131313131313';
export const NEW_STORED_HOUSEHOLD_ID = '14141414-1414-4414-8414-141414141414';

/** The new household as the saved-household store answers its save. */
export const NEW_SAVED_HOUSEHOLD: SavedHousehold = {
  id: NEW_SAVED_HOUSEHOLD_ID,
  countryId: 'us',
  label: null,
  householdId: NEW_STORED_HOUSEHOLD_ID,
  household: NEW_DRAFT_HOUSEHOLD.withId(NEW_STORED_HOUSEHOLD_ID),
  createdAt: TIMESTAMPS.CREATED,
  updatedAt: TIMESTAMPS.UPDATED,
};

/** What `prepareV2RunRecords` answers: the run's two policies and its dynamic. */
export const PREPARED_REFORM_POLICY_ID = '15151515-1515-4515-8515-151515151515';
export const PREPARED_DYNAMIC_ID = '16161616-1616-4616-8616-161616161616';

/** The household report API v2 created, and the run it started. */
export const SUBMITTED_REPORT_ID = '17171717-1717-4717-8717-171717171717';
export const SUBMITTED_RUN_ID = '18181818-1818-4818-8818-181818181818';

/** The user-report association the run saves the report as: its ID is the report's link. */
export const SAVED_USER_REPORT_ID = '19191919-1919-4919-8919-191919191919';

/** The saved reform the run's draft was saved as. */
export const RUN_REFORM_ID = '20202020-2020-4020-8020-202020202020';

export const SAVED_USER_REPORT: FlagshipReportRecord = {
  id: SAVED_USER_REPORT_ID,
  countryId: 'us',
  apiReportId: null,
  reportId: SUBMITTED_REPORT_ID,
  reportRunId: SUBMITTED_RUN_ID,
  title: 'Child tax credit at $3,000',
  sourceNote: null,
  reformId: RUN_REFORM_ID,
  createdAt: TIMESTAMPS.CREATED,
} as FlagshipReportRecord;

export const SAVED_USER_REPORT_PATH = `/us/report/${SAVED_USER_REPORT_ID}`;

/** The reform's provisions, as Build runs them. */
export const HOUSEHOLD_RUN_PROVISIONS: RunReportProvision[] = [
  {
    path: 'gov.irs.credits.ctc.amount.base',
    breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
    unit: 'currency-USD',
    baselineValue: 2000,
    value: 3000,
  },
];

/** A household report item as `submitV2HouseholdReport` answers it, pending its run. */
export const SUBMITTED_HOUSEHOLD_REPORT = {
  id: SUBMITTED_REPORT_ID,
  kind: 'household',
  status: 'pending',
  run: { id: SUBMITTED_RUN_ID },
};
