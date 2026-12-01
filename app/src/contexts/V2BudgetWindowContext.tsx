import { createContext, useContext } from 'react';

/**
 * The budget-window report the shown v2 report's page is, by its API v2
 * ID: the budget-window views read the window from it (useV2BudgetWindow).
 * Outside a budget window's page there is none, and those views read and
 * submit nothing on the v2 routes.
 */
export const V2BudgetWindowContext = createContext<string | null>(null);

/**
 * The run of that window the page shows: the budget-window views read the
 * window at it, sharing the page's own read. None names no run, and API v2
 * picks one.
 */
export const V2BudgetWindowRunContext = createContext<string | null>(null);

export function useV2BudgetWindowReportId(): string | null {
  return useContext(V2BudgetWindowContext);
}

export function useV2BudgetWindowRunId(): string | null {
  return useContext(V2BudgetWindowRunContext);
}
