import { createContext, useContext } from 'react';

/**
 * What the shown v2 report's page knows about its budget window's report
 * before any budget-window view asks for it. A browser record keeps the
 * window's report (`budgetWindowReportId`), so nothing is submitted until
 * the record has loaded, and the kept report is read rather than another
 * submitted. Outside a v2 report's page nothing is kept and nothing waits.
 */
export interface KeptBudgetWindow {
  /** Whether the page has read this session's record of the report (or found none). */
  recordKnown: boolean;
  /** The budget-window report the record keeps, if any. */
  reportId: string | null;
}

export const KeptBudgetWindowContext = createContext<KeptBudgetWindow>({
  recordKnown: true,
  reportId: null,
});

export function useKeptBudgetWindow(): KeptBudgetWindow {
  return useContext(KeptBudgetWindowContext);
}
