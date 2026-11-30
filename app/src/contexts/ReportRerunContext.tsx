import { createContext, useContext } from 'react';
import type { ReportRerunState } from '@/hooks/useV2PageRerun';

/**
 * An API v2 report page's re-run, for views inside the page that
 * re-run it themselves, such as the Local areas tab: the same re-run the
 * page's notice starts, of every report the page shows, switched at once
 * when all have succeeded.
 */
export interface ReportRerun {
  state: ReportRerunState;
  /**
   * Runs the page's reports again. Rejects when a re-run request is
   * refused, with API v2's message; a run that fails later only shows in
   * `state`.
   */
  rerun: (options: { force: boolean }) => Promise<void>;
}

/** The report page's re-run; null outside an API v2 report page. */
export const ReportRerunContext = createContext<ReportRerun | null>(null);

export function useReportRerun(): ReportRerun | null {
  return useContext(ReportRerunContext);
}
