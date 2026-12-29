import { useQuery } from '@tanstack/react-query';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipReportStore } from '@/hooks/useFlagshipStores';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';

/**
 * This session's records of the reports that include one of its saved
 * households (`savedHouseholdId`, the user-household association's ID),
 * newest first (FlagshipReportStore.findIncludingHousehold). It is read
 * under the report lists' key, so every run, save, rename or archive that
 * reads those again (`flagshipReportQueryKeys.all`) reads it again too, as
 * does a saved household added to or removed from a report's Household tab
 * (`flagshipReportQueryKeys.includingAnyHousehold`).
 */
export function useReportsIncludingHousehold(savedHouseholdId: string) {
  const { store, scope } = useFlagshipReportStore();
  const countryId = useCurrentCountry();
  return useQuery({
    queryKey: flagshipReportQueryKeys.includingHousehold(scope, countryId, savedHouseholdId),
    queryFn: () => store.findIncludingHousehold(savedHouseholdId),
  });
}
