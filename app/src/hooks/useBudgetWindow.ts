import { useQuery } from '@tanstack/react-query';
import { fetchBudgetWindow, type BudgetWindowParams } from '@/api/budgetWindow';
import { useReportCalculationRoutes } from '@/contexts/ReportCalculationRoutesContext';
import { useV2BudgetWindow } from '@/hooks/useV2Reports';

/** How often a running window is checked on. */
const POLL_MS = 5000;

export const budgetWindowQueryKey = (
  countryId: string,
  reformPolicyId: string | undefined,
  baselinePolicyId: string | undefined,
  params: BudgetWindowParams
) => [
  'flagship-budget-window',
  countryId,
  reformPolicyId,
  baselinePolicyId,
  params.region,
  params.startYear,
  params.windowSize,
];

/**
 * A budget-window run for one reform, started only when `enabled` — a
 * window runs a simulation for every year, so nothing starts it but the
 * reader. While it computes, the query checks on it every few seconds.
 * On a v2 report (ReportCalculationRoutesContext 'v2') the policies are
 * v2 policies and the region a catalog code, and the window is the
 * comparison's v2 budget-window report (useV2BudgetWindow); otherwise it
 * is v1's budget-window route, as before.
 */
export function useBudgetWindow(
  countryId: string,
  reformPolicyId: string | undefined,
  baselinePolicyId: string | undefined,
  params: BudgetWindowParams,
  { enabled }: { enabled: boolean }
) {
  const routes = useReportCalculationRoutes();
  const v1Window = useQuery({
    queryKey: budgetWindowQueryKey(countryId, reformPolicyId, baselinePolicyId, params),
    queryFn: () => fetchBudgetWindow(countryId, reformPolicyId!, baselinePolicyId!, params),
    enabled: routes === 'v1' && enabled && !!reformPolicyId && !!baselinePolicyId,
    refetchInterval: (query) => (query.state.data?.status === 'computing' ? POLL_MS : false),
    // A finished window doesn't change; the API caches it for 30 days.
    staleTime: Infinity,
    retry: 2,
  });
  const v2Window = useV2BudgetWindow(countryId, reformPolicyId, baselinePolicyId, params, {
    enabled: routes === 'v2' && enabled,
  });
  return routes === 'v2' ? v2Window : v1Window;
}
