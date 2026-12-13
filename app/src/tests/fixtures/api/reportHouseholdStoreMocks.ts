/**
 * ReportHouseholdChangedElsewhereError's message, word for word: the
 * report household store's answer when the inputs on the Household tab are
 * unchanged but the link, read again, calculates another household.
 */
export const HOUSEHOLD_CHANGED_ELSEWHERE_MESSAGE =
  'This household was changed elsewhere after the report opened. Reopen the report to see it as it is now.';

/**
 * Households a change made elsewhere, after the Household tab read the
 * list, moves a saved household and its link to: the saved household's new
 * household, set up for another year, and its copy into the link's year,
 * which the link then calculates. Each has inputs for one year, so API v2
 * can copy it.
 */
export const HOUSEHOLDS_CHANGED_ELSEWHERE = {
  SAVED: 'a7a7a7a7-a7a7-4a7a-8a7a-a7a7a7a7a7a7',
  COPY: 'b8b8b8b8-b8b8-4b8b-8b8b-b8b8b8b8b8b8',
} as const;
