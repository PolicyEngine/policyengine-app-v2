import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { SAVED_HOUSEHOLD_IDS } from '@/tests/fixtures/api/savedHouseholdMocks';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { reportItem } from '@/tests/fixtures/api/v2UserMocks';
import type { UserReportItem } from '@/types/v2User';

/**
 * What a saved household's own page shows for the saved family
 * (FAMILY_HOUSEHOLD, saved at TIMESTAMPS.CREATED): who it describes and
 * when it was saved, under its name, as a saved reform's page says how
 * many provisions it has and when it was saved.
 */
export const FAMILY_SUMMARY = 'Married · 2 children · saved Oct 12, 2026';

/** The table of the family's inputs, by its accessible name. */
export const HOUSEHOLD_INPUTS_TABLE = 'Household inputs';

/** Whose inputs the table lists for the family: each of its people, as the builder names them. */
export const FAMILY_PEOPLE = [
  'You',
  'Your partner',
  'Your first dependent',
  'Your second dependent',
];

/** The list of saved households' address, in the US. */
export const US_HOUSEHOLDS_PATH = '/us/households';

/** The saved family's own page: its user-household association's ID under the list's address. */
export const FAMILY_PAGE_PATH = `${US_HOUSEHOLDS_PATH}/${SAVED_HOUSEHOLD_IDS.FAMILY}`;

/** The new household's page, which "New household" opens. */
export const NEW_HOUSEHOLD_PATH = `${US_HOUSEHOLDS_PATH}/new`;

/** A user-household association's ID that the account does not hold. */
export const UNKNOWN_SAVED_HOUSEHOLD_ID = '9d3c7f0a-0000-4000-8000-000000000000';

/** What a household's page says at an address no saved household has. */
export const NOT_SAVED_NOTICE = 'This household is not among your saved households.';

/** What a household's page says for one saved before households moved to API v2. */
export const CANNOT_OPEN_NOTICE = 'This household cannot be opened here.';

/** The list on a saved household's page, by its heading and accessible name. */
export const HOUSEHOLD_REPORTS_HEADING = 'Reports that include this household';

/** A saved household's run box, by its accessible name. */
export const HOUSEHOLD_RUN_BOX = 'Create a report for this household';

/** What the list on a saved household's page says when its reports could not be read. */
export const HOUSEHOLD_REPORTS_FAILED = 'Could not load the reports';

/**
 * The user-report associations of the saved family's reports, by what each
 * report is: the household report under a saved reform, its household
 * report of current law alone, and a society-wide report whose Household
 * tab holds it.
 */
export const FAMILY_REPORT_IDS = {
  REFORM: 'a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3',
  CURRENT_LAW: 'b4b4b4b4-b4b4-4b4b-8b4b-b4b4b4b4b4b4',
  SOCIETY_WIDE: 'c5c5c5c5-c5c5-4c5c-8c5c-c5c5c5c5c5c5',
} as const;

/** Each of the family's reports' names, as their associations store them. */
export const FAMILY_REPORT_NAMES = {
  REFORM: 'Expand the CTC',
  CURRENT_LAW: 'Current law',
  SOCIETY_WIDE: 'Nationwide',
} as const;

/** Another household report of current law alone, for the family's list's second household report. */
const CURRENT_LAW_HOUSEHOLD_REPORT_ID = 'd6d6d6d6-d6d6-4d6d-8d6d-d6d6d6d6d6d6';

/**
 * The family's reports as `GET /v2/user-reports` with its
 * `user_household_id` answers them: oldest first, the household report
 * under the reform (2026-12-20), current law alone (2026-12-21), then the
 * society-wide report (2026-12-22).
 */
export function familyReportItems(): UserReportItem[] {
  return [
    reportItem({
      id: FAMILY_REPORT_IDS.REFORM,
      name: FAMILY_REPORT_NAMES.REFORM,
      report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      current_run_id: V2_HOUSEHOLD_REPORT_IDS.RUN,
      legacy_report_id: null,
      created_at: '2026-12-20T09:00:00+00:00',
    }),
    reportItem({
      id: FAMILY_REPORT_IDS.CURRENT_LAW,
      name: FAMILY_REPORT_NAMES.CURRENT_LAW,
      report_id: CURRENT_LAW_HOUSEHOLD_REPORT_ID,
      legacy_report_id: null,
      created_at: '2026-12-21T09:00:00+00:00',
    }),
    reportItem({
      id: FAMILY_REPORT_IDS.SOCIETY_WIDE,
      name: FAMILY_REPORT_NAMES.SOCIETY_WIDE,
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: V2_REPORT_RUN_ID,
      legacy_report_id: null,
      created_at: '2026-12-22T09:00:00+00:00',
    }),
  ];
}
