import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { fetchV2SurveyHouseholds, type V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import { isV2ApiError } from '@/api/v2UserClient';
import { useV2ReportClient } from '@/hooks/useV2Reports';

/** The run whose survey households a page reads. */
export interface SurveyHouseholdsRun {
  countryId: string;
  /** The report, or the budget window that holds the year shown. */
  reportId: string;
  /** The report's run, or the budget window's own run. */
  runId: string;
  /** The budget window's year shown; none for a report of one year. */
  year?: number;
}

/** How often a failed read is sent again by itself. */
const RETRIES = 2;

/** Whether API v2 refused the read (a 4xx answer). Only the reader's own "Try again" sends it again. */
const isRefusal = (error: unknown) =>
  isV2ApiError(error) && error.status >= 400 && error.status < 500;

/**
 * The survey households of a US nationwide or state report's run. They load once for
 * each report, run and year, the first time `enabled` is true, and stay for
 * the visit: a finished run's households never change. Two answers are
 * several megabytes each, so they are not compared with each other either.
 * A refusal stays for the visit too.
 */
export function useV2SurveyHouseholds(
  run: SurveyHouseholdsRun | null,
  { enabled }: { enabled: boolean }
): UseQueryResult<V2SurveyHouseholds> {
  const client = useV2ReportClient();
  return useQuery({
    queryKey: [
      'v2-survey-households',
      run?.countryId,
      run?.reportId,
      run?.runId,
      run?.year ?? null,
    ],
    queryFn: () =>
      fetchV2SurveyHouseholds(run!.countryId, run!.reportId, {
        runId: run!.runId,
        year: run!.year,
        client,
      }),
    enabled: ({ state }) => enabled && run !== null && !isRefusal(state.error),
    staleTime: Infinity,
    gcTime: Infinity,
    structuralSharing: false,
    retry: (failureCount, error) => !isRefusal(error) && failureCount < RETRIES,
  });
}
