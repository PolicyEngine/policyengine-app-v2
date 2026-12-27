import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { FOREVER } from '@/constants';
import type { ReportToChange } from '@/libs/flagship/reportToChange';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  CTC_BASE_PATH,
  FLAT_CTC_PROVISION,
  OTHER_REPORT_RECORD,
  OWN_REPORT_RECORD,
  OWN_REPORT_TITLE,
} from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import type { Reform } from '@/types/ingredients/Reform';

/** Fixtures for a change of a saved report: the report, its saved reform and what API v2 refuses. */

/** The saved reform the report was run from: one user-policy association. */
export const REPORT_REFORM_ID = '1a1a1a1a-1a1a-4a1a-8a1a-1a1a1a1a1a1a';
/** Another saved reform, which holds the values the report changes to. */
export const MATCHING_REFORM_ID = '2b2b2b2b-2b2b-4b2b-8b2b-2b2b2b2b2b2b';
/** The saved reform a change makes when the report's own has to stay as it is. */
export const NEW_REFORM_ID = '3c3c3c3c-3c3c-4c3c-8c3c-3c3c3c3c3c3c';
/** The report number API v2 answers a new association with. */
export const NEW_REPORT_LINK = '4d4d4d4d-4d4d-4d4d-8d4d-4d4d4d4d4d4d';

export const REPORT_REFORM_NAME = 'Family credit';

/** The credit's value the owner types, from 2026 on. */
export const CHANGED_CTC_VALUE = 3000;

const ctcParameters = (value: number): Reform['parameters'] => [
  { name: CTC_BASE_PATH, values: [{ startDate: '2026-01-01', endDate: FOREVER, value }] },
];

/** The reform's changes with the owner's new value, as a saved reform keeps them. */
export const CHANGED_PARAMETERS = ctcParameters(CHANGED_CTC_VALUE);

/** The same changes as the run sends them. */
export const CHANGED_PROVISION: RunReportProvision = {
  ...FLAT_CTC_PROVISION,
  value: CHANGED_CTC_VALUE,
  intervals: CHANGED_PARAMETERS[0].values,
};

/** The saved reform the report was run from, at the report's own value. */
export const REPORT_REFORM: Reform = {
  id: REPORT_REFORM_ID,
  countryId: 'us',
  label: REPORT_REFORM_NAME,
  parameters: ctcParameters(2500),
  baseline: 'current-law',
  provenance: { source: 'manual' },
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
};

/** Another saved reform with the owner's new value. */
export const MATCHING_REFORM: Reform = {
  ...REPORT_REFORM,
  id: MATCHING_REFORM_ID,
  label: 'Credit of $3,000',
  parameters: CHANGED_PARAMETERS,
};

/** The owner's record of the report being changed, run from REPORT_REFORM. */
export const CHANGED_REPORT_RECORD: FlagshipReportRecord = {
  ...OWN_REPORT_RECORD,
  reformId: REPORT_REFORM_ID,
};

/** Another report of the owner's, run from the same saved reform. */
export const SAME_REFORM_REPORT_RECORD: FlagshipReportRecord = {
  ...OTHER_REPORT_RECORD,
  reformId: REPORT_REFORM_ID,
};

/** Another report of the owner's, which is compared with that saved reform. */
export const COMPARED_REPORT_RECORD: FlagshipReportRecord = {
  ...OTHER_REPORT_RECORD,
  reformId: MATCHING_REFORM_ID,
  baselineReformId: REPORT_REFORM_ID,
};

/** The report as the panel and Build name it to the hook. */
export const REPORT_TO_CHANGE: ReportToChange = {
  id: CHANGED_REPORT_RECORD.id,
  link: CHANGED_REPORT_RECORD.id,
  name: OWN_REPORT_TITLE,
  reformId: REPORT_REFORM_ID,
  parameters: REPORT_REFORM.parameters,
};

/** A parameter that isn't among the report's own changes. */
export const CREDIT_MAXIMUM_PATH = 'gov.irs.credits.eitc.max[0].amount';
const CURRENT_CREDIT_MAXIMUM = 664;

const withCreditMaximum = (value: number): Reform => ({
  ...REPORT_REFORM,
  parameters: [
    ...REPORT_REFORM.parameters,
    {
      name: CREDIT_MAXIMUM_PATH,
      values: [{ startDate: '2026-01-01', endDate: FOREVER, value }],
    },
  ],
});

/** The report's saved reform after its owner added a parameter to it, which the report never ran. */
export const REFORM_EDITED_SINCE = withCreditMaximum(900);

/** The report's saved reform with a value its owner set back to current law. */
export const REFORM_WITH_CURRENT_LAW_VALUE = withCreditMaximum(CURRENT_CREDIT_MAXIMUM);

/** Puts current law for that parameter in the store, beside no other. */
export function seedCreditMaximumMetadata(): void {
  seedMetadata({
    countryId: 'us',
    parameters: {
      [CREDIT_MAXIMUM_PATH]: { values: { '2026-01-01': CURRENT_CREDIT_MAXIMUM } },
    },
    regions: [],
    firstYear: 2025,
    lastYear: 2027,
  });
}

/** API v2's refusals of a change, in its own words. */
export const PUBLISHED_REFUSAL = `Saved report ${CHANGED_REPORT_RECORD.id} is published, so it can't name another report; withdraw its published page first`;
/** Why a household can't be copied into the report's new year (policyengine-api's `user_report_households`). */
export const HOUSEHOLD_COPY_REFUSALS = {
  severalYears:
    "The household has inputs for more than one year (2025, 2026): changing the year can't choose which values to copy",
  otherPeriod:
    "The household's value of 'employment_income' is set by a period other than a year or ETERNITY: changing the year would leave it in the old year, so the household can't be copied",
  notStored: "The household's copy into 2027 can't be stored: benunits is not a US collection",
};
export const HOUSEHOLD_KIND_REFUSAL = `User-report association ${CHANGED_REPORT_RECORD.id} has linked households, so it can name only an economy or budget-window report; report ${NEW_REPORT_LINK} is a household report`;
export const NO_REPORT_REFUSAL = `User-report association ${CHANGED_REPORT_RECORD.id} not found`;
