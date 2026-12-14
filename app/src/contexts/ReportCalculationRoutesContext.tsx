import { createContext, useContext } from 'react';
import type { V3ApiRoutes } from '@/libs/flagship/v3ApiRoutes';

/**
 * Which routes the shown report's calculations are on, for the report's
 * sections that calculate more on their own: its budget window, a
 * nationwide report's districts, its UK local areas and its households. A
 * v2 report's page, and the bill page on the v2 routes, provide 'v2': the
 * policies are v2 policies and the region a catalog code, so the window is
 * a v2 budget-window report, and no section sends them to a v1 calculation.
 * Everything else, including a v1 report shown on the v2 routes until it
 * is migrated, is 'v1', the default, and calculates as before.
 */
export const ReportCalculationRoutesContext = createContext<V3ApiRoutes>('v1');

export function useReportCalculationRoutes(): V3ApiRoutes {
  return useContext(ReportCalculationRoutesContext);
}
