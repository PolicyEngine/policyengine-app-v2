import { createContext, useContext } from 'react';

/**
 * The run each API v2 report on a page is read by, by report ID: the run
 * the page's first read answered, or the one a re-run switched it to. The
 * report page provides it, so a budget window's views, which read the
 * window on their own, read the same run as the page. A report it does
 * not name is read at API v2's default run.
 */
export const ShownReportRunsContext = createContext<Readonly<Record<string, string>>>({});

export function useShownReportRuns(): Readonly<Record<string, string>> {
  return useContext(ShownReportRunsContext);
}
