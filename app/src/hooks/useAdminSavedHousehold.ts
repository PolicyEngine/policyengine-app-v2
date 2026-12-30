import { useQuery } from '@tanstack/react-query';
import { fetchHouseholdById } from '@/api/household';
import type { components } from '@/api/publicApi/schema';
import { isLegacyId } from '@/api/v2Associations';
import { fetchV2Household } from '@/api/v2Households';
import { V1_HOUSEHOLD_GC_TIME, v1HouseholdKey, v2StoredHouseholdKeys } from '@/libs/queryKeys';
import { Household } from '@/models/Household';
import type { V1HouseholdMetadataEnvelope } from '@/models/household/v1Types';
import { householdFromV2Item } from '@/models/household/v2DocumentCodec';
import type { V2HouseholdItem } from '@/types/v2Households';

/** One of a user's saved households, as the admin's saved-items read returns it. */
export type AdminSavedHousehold = components['schemas']['UserHouseholdItem'];

/** The app's model of a household read from either API; one function, so the query keeps its result. */
const householdFromRead = (read: V1HouseholdMetadataEnvelope | V2HouseholdItem) =>
  'household_data' in read ? householdFromV2Item(read) : Household.fromV1Metadata(read);

/**
 * The household a saved household record points to. A record that names
 * an API v1 household (`legacy_household_id`), which is what app v3 saves
 * on API v1, is read from API v1, even when it names an API v2 household
 * too. A record that names only an API v2 household (`household_id`) is
 * read from API v2 (`GET /v2/households/{id}`), which the calculator
 * forwards. Both reads are public and change nothing.
 *
 * Households never change, so each is read once and kept. As the policy
 * reads, a failed read is not retried: the dialog offers "Try again". A
 * record that points to neither kind of household fails without a read.
 */
export function useAdminSavedHousehold(household: AdminSavedHousehold) {
  const countryId = household.country_id;
  const v1HouseholdId = isLegacyId(household.legacy_household_id)
    ? String(household.legacy_household_id)
    : null;
  const v2HouseholdId = v1HouseholdId ? null : (household.household_id ?? null);
  return useQuery<V1HouseholdMetadataEnvelope | V2HouseholdItem, Error, Household>({
    // A record that points to no household has its own key: its failure is its own.
    queryKey: v1HouseholdId
      ? v1HouseholdKey(countryId, v1HouseholdId)
      : v2HouseholdId
        ? v2StoredHouseholdKeys.byId(countryId, v2HouseholdId)
        : ['saved-household-without-household', household.id],
    queryFn: () => {
      if (v1HouseholdId) {
        return fetchHouseholdById(countryId, v1HouseholdId);
      }
      if (v2HouseholdId) {
        return fetchV2Household(countryId, v2HouseholdId);
      }
      return Promise.reject(new Error('This saved household points to no household.'));
    },
    select: householdFromRead,
    staleTime: Infinity,
    gcTime: V1_HOUSEHOLD_GC_TIME,
    retry: false,
  });
}
