import { createContext, useContext } from 'react';
import type { ReportRerunState } from '@/hooks/useV2PageRerun';

/**
 * An API v2 report page's re-run, for views inside the page that re-run
 * it themselves, such as a budget window's views: the same re-run the
 * page's notice starts, of the page's report (an economy report, or the
 * whole budget window), which switches the page when it has succeeded.
 */
export interface ReportRerun {
  state: ReportRerunState;
  /**
   * Runs the page's report again. Rejects when a re-run request is
   * refused, with API v2's message; a run that fails later only shows in
   * `state`.
   */
  rerun: (options: { force: boolean }) => Promise<void>;
  /**
   * Whether the reader may run the report again: the owner of its saved
   * report may; a reader of someone else's shared link may not (Anthony's
   * decision of 2026-12-02). Views offer no re-run when this is false.
   */
  canRerun: boolean;
}

/** The report page's re-run; null outside an API v2 report page. */
export const ReportRerunContext = createContext<ReportRerun | null>(null);

export function useReportRerun(): ReportRerun | null {
  return useContext(ReportRerunContext);
}
