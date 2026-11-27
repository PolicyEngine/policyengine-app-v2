import { createContext, useContext } from 'react';

/**
 * The run each detailed-save report on a page is read by, by report ID,
 * once the reader has run the page's reports again. The report page
 * provides it, so the budget-window views and the other years, which read
 * their reports on their own, read the same runs as the page. A report it
 * does not name is read by API v1's default run.
 */
export const ShownReportRunsContext = createContext<Readonly<Record<string, string>>>({});

export function useShownReportRuns(): Readonly<Record<string, string>> {
  return useContext(ShownReportRunsContext);
}
