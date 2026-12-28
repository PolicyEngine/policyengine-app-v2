import { createContext, useContext } from 'react';
import type { V2EconomyReportItem } from '@/api/v2Reports';

/**
 * The API v2 economy report whose results an API v2 report page, or a
 * bill's page on API v2, shows, for the page's sections that read more
 * about it: its Districts tab finds or creates the states' reports, its
 * Breakdowns tab reads its run's survey households, and its Local areas
 * tab finds or creates the report's local-area report, from it.
 */
export interface V2ShownReport {
  /**
   * The economy report shown: the report itself, or the year of its budget
   * window on view, read as an economy report. A window year's `id` and
   * `dataset_independent_key` are the window's, and its `run` is the year's
   * report run.
   */
  report: V2EconomyReportItem;
}

export const V2ShownReportContext = createContext<V2ShownReport | null>(null);

/** The API v2 report the page shows; null on any other page, and on a bill's page until its full results are in. */
export function useV2ShownReport(): V2ShownReport | null {
  return useContext(V2ShownReportContext);
}
