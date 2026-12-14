import { createContext, useContext } from 'react';
import type { V3ApiRoutes } from '@/libs/flagship/v3ApiRoutes';

/**
 * Which routes the shown report's calculations are on, for the report's
 * sections that calculate more on their own: its budget window, a
 * nationwide report's districts, its UK local areas and its households. An
 * API v2 report's page, and the bill page with app v3 on API v2, provide
 * 'v2': the policies are API v2 policies and the region a catalog code, so
 * the window is an API v2 budget-window report, and no section sends them
 * to an API v1 calculation. Everything else, including an API v1 report
 * shown until it is migrated, is 'v1', the default, and calculates as
 * before.
 */
export const ReportCalculationRoutesContext = createContext<V3ApiRoutes>('v1');

export function useReportCalculationRoutes(): V3ApiRoutes {
  return useContext(ReportCalculationRoutesContext);
}
