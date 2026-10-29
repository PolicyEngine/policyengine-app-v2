import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector, useStore } from 'react-redux';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipReportStore, useResolveV2ParameterIds } from '@/hooks/useFlagshipStores';
import { markDraftRun } from '@/libs/draftReform';
import {
  flagshipReportQueryKeys,
  runFlagshipReport,
  RunReportBaseline,
  RunReportProvision,
} from '@/libs/flagship/runReport';
import { selectV2Catalog } from '@/reducers/metadataReducer';
import { RootState } from '@/store';

/**
 * Runs the flagship report pipeline for a set of provisions and
 * navigates to the report page, exposing pending/error state for the
 * triggering button.
 */
export function useRunFlagshipReport() {
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const queryClient = useQueryClient();
  const currentLawId = useSelector((state: RootState) => state.metadata.currentLawId);
  const reportStore = useFlagshipReportStore();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const reduxStore = useStore<RootState>();
  const resolveParameterIds = useResolveV2ParameterIds();
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Warm the report's chart bundle while the user is reviewing the reform.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import('@/pages/flagship/Report.page').catch(() => {
        // Navigation retries the normal import if preloading fails.
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, []);

  const run = async (
    title: string,
    sourceNote: string,
    provisions: RunReportProvision[],
    reformId?: string | null,
    year?: number,
    {
      fromDraft = false,
      region,
      windowYears,
      baseline,
    }: {
      /** A run from the draft hands the draft over: its report clears it. */
      fromDraft?: boolean;
      /** A state or congressional district ("state/ca"); the whole country when unset. */
      region?: string;
      /** Years of budget to score alongside the report, e.g. 10. */
      windowYears?: number;
      /** A saved reform to compare with; current law when unset. */
      baseline?: RunReportBaseline;
    } = {}
  ) => {
    if (isRunning) {
      return;
    }
    if (!currentLawId) {
      setError('Model metadata is still loading — try again in a moment.');
      return;
    }
    setIsRunning(true);
    setError(null);
    try {
      const userReportId = await runFlagshipReport({
        countryId,
        title,
        sourceNote,
        provisions,
        currentLawId: Number(currentLawId),
        parameters,
        reformId,
        year,
        region,
        windowYears,
        baseline,
        // With accounts, the run's record goes through the API (the account,
        // or this browser's unauthenticated user); otherwise this browser's.
        accountReportStore: reportStore.isAccount ? reportStore.store : null,
        // On the v2 routes the run's policies and region come from the catalog loaded on demand.
        v2: {
          catalog: selectV2Catalog(reduxStore.getState()),
          regions,
          resolveParameterIds,
        },
      });
      if (fromDraft) {
        markDraftRun(userReportId);
      }
      // Your reforms lists the new report at once, not when its cache goes stale.
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.statuses });
      nav.push(`/${countryId}/report/${userReportId}`);
    } catch {
      setError('Could not start the report. Try again.');
      setIsRunning(false);
    }
  };

  return { run, isRunning, error };
}
