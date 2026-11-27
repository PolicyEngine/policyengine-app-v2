/**
 * The budget-window years a signed-in session asked for on the v1 report
 * page, by the link they were asked on: on the v2 routes, a numbered link
 * that no v2 report was migrated from opens there with accounts too. A
 * signed-in session writes nothing to this browser's storage (see
 * sessionData), so they are kept in memory, and forgotten when the
 * session ends.
 */
const yearsByLink = new Map<string, string[]>();

export const signedInRequestedYears = {
  get(link: string): string[] | undefined {
    return yearsByLink.get(link);
  },
  set(link: string, years: string[]): void {
    yearsByLink.set(link, years);
  },
};

/** Forgets every link's years: when a signed-in session ends, and between tests. */
export function forgetSignedInRequestedYears(): void {
  yearsByLink.clear();
}
