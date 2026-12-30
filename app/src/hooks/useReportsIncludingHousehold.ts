import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipReportStore } from '@/hooks/useFlagshipStores';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';

/**
 * This session's records of the reports that include one of its saved
 * households (`savedHouseholdId`, the user-household association's ID),
 * newest first (FlagshipReportStore.findIncludingHousehold). It is read
 * under the report lists' key, so every run, save, rename or archive that
 * reads those again (`flagshipReportQueryKeys.all`) reads it again too. So
 * does every change to which reports a saved household is on
 * (`useHouseholdReportListsChanged`): an add, save, edit or removal on a
 * report's Household tab, and the household added to a new society-wide
 * report from its household report.
 */
export function useReportsIncludingHousehold(savedHouseholdId: string) {
  const { store, scope } = useFlagshipReportStore();
  const countryId = useCurrentCountry();
  return useQuery({
    queryKey: flagshipReportQueryKeys.includingHousehold(scope, countryId, savedHouseholdId),
    queryFn: () => store.findIncludingHousehold(savedHouseholdId),
  });
}

/**
 * Marks every saved household page's list of the reports that include it
 * stale, so each reads it again. Call it after a change to which reports a
 * saved household is on, whether or not the change was answered: a save
 * that fails after API v2 has stored part of it has still changed them.
 */
export function useHouseholdReportListsChanged() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      void queryClient.invalidateQueries({
        queryKey: flagshipReportQueryKeys.includingAnyHousehold,
      }),
    [queryClient]
  );
}
