import { createContext, useContext } from 'react';
import type { V3ApiRoutes } from '@/libs/flagship/v3ApiRoutes';

/**
 * Which API the shown report's policies are on, for the report's sections
 * that calculate more on their own: its budget window, a nationwide
 * report's districts, UK local areas, and the Household tab's households,
 * policies and earnings variation (useRequestedHouseholdRun,
 * useFlagshipHouseholdPolicies, HouseholdBreakdowns,
 * HouseholdVariationKeeper). An API v2 report's page (V2EconomyReportPage,
 * SavedHouseholdReportPage) provides 'v2', and the bill page and the
 * standalone household report page provide V3_API_ROUTES: the policies
 * are API v2 policies and the region a catalog code, so the window is an
 * API v2 budget-window report, and no section sends them to an API v1
 * calculation. Only on 'v2' does a report have a Breakdowns tab, whose
 * survey households API v2 alone answers. Everything else, including an API v1 report on
 * FlagshipReportPage at either setting, is 'v1', the default, and
 * calculates on API v1 as before.
 */
export const ReportCalculationRoutesContext = createContext<V3ApiRoutes>('v1');

export function useReportCalculationRoutes(): V3ApiRoutes {
  return useContext(ReportCalculationRoutesContext);
}
