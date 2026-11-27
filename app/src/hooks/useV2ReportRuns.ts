import { useQuery } from '@tanstack/react-query';
import { fetchMe } from '@/api/v2Me';
import { listV2ReportRuns } from '@/api/v2ReportRuns';
import { useCountryContext } from '@/contexts/CountryContext';
import { useAuthStatus } from '@/libs/auth/AuthContext';
import { useV2UserClient } from '@/libs/auth/useV2UserClient';
import { isAssociationCountry } from '@/types/v2User';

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
 * lets force a re-run. Read from `/v2/me` under the account page's query
 * key, so the two share it; a signed-out reader is never an admin, and
 * nothing is asked.
 */
export function useIsAdminUser(): boolean {
  const auth = useAuthStatus();
  const countryId = useCountryContext();
  const client = useV2UserClient();
  const accountCountry = isAssociationCountry(countryId) ? countryId : null;
  const signedIn = auth.status === 'signed_in' && !!accountCountry;
  const me = useQuery({
    queryKey: ['account', auth.subject, countryId],
    queryFn: () => fetchMe(client, accountCountry!),
    enabled: signedIn,
    staleTime: 5 * 60_000,
  });
  return signedIn && me.data?.user_type === 'admin';
}
