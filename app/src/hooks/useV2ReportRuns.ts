import { useQuery } from '@tanstack/react-query';
import { listV2ReportRuns } from '@/api/v2ReportRuns';
import { useUserType } from '@/hooks/useUserType';

export const v2ReportRunsQueryKey = (countryId: string, reportId: string) =>
  ['v2-report-runs', countryId, reportId] as const;

/**
 * A detailed-save report's runs, newest first, with the versions API v1
 * runs now: its run history, and where a newer result someone else
 * calculated is found. Reading starts no run. Nothing is read without an
 * ID.
 */
export function useV2ReportRuns(countryId: string, reportId: string | undefined) {
  return useQuery({
    queryKey: v2ReportRunsQueryKey(countryId, reportId ?? ''),
    queryFn: () => listV2ReportRuns(countryId, reportId!),
    enabled: !!reportId,
    staleTime: 60_000,
  });
}

/**
 * Whether the reader is a signed-in admin user, the only users API v1
 * lets force a re-run: useUserType's answer, so `/v2/me` is asked as the
 * account page asks it, and never for a signed-out reader or on the
 * sign-in callback page.
 */
export function useIsAdminUser(): boolean {
  return useUserType() === 'admin';
}
