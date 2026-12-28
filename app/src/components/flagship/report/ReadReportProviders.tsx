import { useMemo, type ReactNode } from 'react';
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { V2ReportItem } from '@/api/v2Reports';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { ReportRerunContext, type ReportRerun } from '@/contexts/ReportRerunContext';
import { V2BudgetWindowContext, V2BudgetWindowRunContext } from '@/contexts/V2BudgetWindowContext';
import { v2ReportQueryKeys } from '@/hooks/useV2Reports';

/** "Try again" on a card reads again; nothing here starts a calculation. */
const NO_RERUN: ReportRerun = {
  state: { status: 'idle' },
  rerun: async () => {},
  canRerun: false,
};

/**
 * What the cards of a report read from the page around them, where the
 * server has read the report at one of its runs and nobody can run it again.
 */
export default function ReadReportProviders({
  countryId,
  report,
  runId,
  children,
}: {
  countryId: string;
  /** The report as the server read it at the run `runId`. */
  report: Pick<V2ReportItem, 'id' | 'kind'>;
  runId: string;
  children: ReactNode;
}) {
  // The cards that read the report themselves find it as the server read it.
  const cachedReport = useMemo(() => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(v2ReportQueryKeys.report(countryId, report.id, runId), report);
    return dehydrate(queryClient);
  }, [countryId, report, runId]);
  const isBudgetWindow = report.kind === 'budget_window';
  return (
    <HydrationBoundary state={cachedReport}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <ReportRerunContext.Provider value={NO_RERUN}>
          <V2BudgetWindowContext.Provider value={isBudgetWindow ? report.id : null}>
            <V2BudgetWindowRunContext.Provider value={isBudgetWindow ? runId : null}>
              {children}
            </V2BudgetWindowRunContext.Provider>
          </V2BudgetWindowContext.Provider>
        </ReportRerunContext.Provider>
      </ReportCalculationRoutesContext.Provider>
    </HydrationBoundary>
  );
}
