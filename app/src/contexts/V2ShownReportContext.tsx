import { createContext, useContext } from 'react';
import type { V2EconomyReportItem } from '@/api/v2Reports';

/**
 * The detailed-save economy report whose results a v2 report page shows,
 * for the page's sections that read more about it: its Local areas tab
 * finds or creates the report's local-area report from it.
 */
export interface V2ShownReport {
  /** The economy report shown: the report itself, or the year of its budget window on view. */
  report: V2EconomyReportItem;
  /**
   * Runs the shown report again on the versions API v1 runs now, and has
   * the page follow its new run; absent where the page offers no re-run.
   */
  rerunReport?: () => Promise<unknown>;
}

export const V2ShownReportContext = createContext<V2ShownReport | null>(null);

/** The detailed-save report the page shows; null outside a v2 report page. */
export function useV2ShownReport(): V2ShownReport | null {
  return useContext(V2ShownReportContext);
}
