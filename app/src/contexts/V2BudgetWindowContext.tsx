import { createContext, useContext } from 'react';

/**
 * The budget-window report the shown v2 report's page is, by its API v2
 * ID: the budget-window views read the window from it (useV2BudgetWindow).
 * Outside a budget window's page there is none, and those views read and
 * submit nothing on the v2 routes.
 */
export const V2BudgetWindowContext = createContext<string | null>(null);

export function useV2BudgetWindowReportId(): string | null {
  return useContext(V2BudgetWindowContext);
}
