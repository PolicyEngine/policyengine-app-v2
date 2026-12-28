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

/** How often a failed read is sent again by itself. A refusal (a 4xx answer) never is. */
const RETRIES = 2;

/**
 * The survey households of a US nationwide report's run. They load once for
 * each report, run and year, the first time `enabled` is true, and stay for
 * the visit: a finished run's households never change. Two answers are
 * several megabytes each, so they are not compared with each other either.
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
    enabled: enabled && run !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    structuralSharing: false,
    // A refusal holds no data, so it would be asked for at each return to the window.
    refetchOnWindowFocus: false,
    retry: (failureCount, error) =>
      !(isV2ApiError(error) && error.status >= 400 && error.status < 500) && failureCount < RETRIES,
  });
}
