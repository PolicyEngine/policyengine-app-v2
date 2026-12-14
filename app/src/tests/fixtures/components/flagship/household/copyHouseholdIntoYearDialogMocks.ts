/**
 * CopyHouseholdIntoYearDialog's text, word for word, for a household named
 * `householdName` set up for `householdYear` and a report that calculates
 * `reportYear`.
 */
export const COPY_DIALOG_TEXT = {
  TITLE: (reportYear: string) => `Use this household in ${reportYear}?`,
  BODY: (householdName: string, householdYear: string, reportYear: string) =>
    `"${householdName}" is set up for ${householdYear}. This report calculates ${reportYear}, so PolicyEngine will create a duplicate household, copying the household's values from ${householdYear} to ${reportYear}.`,
  CONFIRM: (reportYear: string) => `Add a copy for ${reportYear}`,
} as const;
