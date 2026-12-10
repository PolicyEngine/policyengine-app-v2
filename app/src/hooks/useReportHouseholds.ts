import { useQuery } from '@tanstack/react-query';
import type { ReportHouseholdStore } from '@/api/reportHouseholdStore';

/** Query keys of the households saved on a saved report's Household tab. */
export const reportHouseholdKeys = {
  all: ['report-households'] as const,
  byReport: (countryId: string, userReportId: string) =>
    [...reportHouseholdKeys.all, countryId, userReportId] as const,
};

/**
 * The households the owner saved on their saved report's Household tab,
 * read each time the tab opens: the tab keeps its own list from then on,
 * and saves each change as it is made. Nothing is read without a store.
 */
export function useReportHouseholdList(
  store: ReportHouseholdStore | null,
  countryId: string,
  userReportId: string | null
) {
  return useQuery({
    queryKey: reportHouseholdKeys.byReport(countryId, userReportId ?? ''),
    queryFn: () => store!.list(),
    enabled: !!store && !!userReportId,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
