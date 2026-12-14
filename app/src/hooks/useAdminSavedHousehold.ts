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
 * The household a saved household record points to: the one stored on API
 * v2 (`household_id`), or the API v1 household (`legacy_household_id`) of a
 * record saved before that and not migrated yet. Both reads are public and
 * change nothing.
 *
 * Households never change, so each is read once and kept. As the policy
 * reads, a failed read is not retried: the dialog offers "Try again". A
 * record that points to neither kind of household fails.
 */
export function useAdminSavedHousehold(household: AdminSavedHousehold) {
  const countryId = household.country_id;
  const v2HouseholdId = household.household_id;
  const v1HouseholdId = isLegacyId(household.legacy_household_id)
    ? String(household.legacy_household_id)
    : null;
  return useQuery<V1HouseholdMetadataEnvelope | V2HouseholdItem, Error, Household>({
    // A record that points to no household has its own key: its failure is its own.
    queryKey: v2HouseholdId
      ? v2StoredHouseholdKeys.byId(countryId, v2HouseholdId)
      : v1HouseholdId
        ? v1HouseholdKey(countryId, v1HouseholdId)
        : ['saved-household-without-household', household.id],
    queryFn: () => {
      if (v2HouseholdId) {
        return fetchV2Household(countryId, v2HouseholdId);
      }
      if (v1HouseholdId) {
        return fetchHouseholdById(countryId, v1HouseholdId);
      }
      return Promise.reject(new Error('This saved household points to no household.'));
    },
    select: householdFromRead,
    staleTime: Infinity,
    gcTime: V1_HOUSEHOLD_GC_TIME,
    retry: false,
  });
}
