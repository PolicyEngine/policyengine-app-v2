import { SAVED_HOUSEHOLD_IDS } from '@/tests/fixtures/api/savedHouseholdMocks';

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
