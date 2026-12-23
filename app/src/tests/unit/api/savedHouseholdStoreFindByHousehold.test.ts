import { describe, expect, test } from 'vitest';
import { ApiSavedHouseholdStore } from '@/api/savedHouseholdStore';
import {
  FAMILY_LABEL,
  routeRequests,
  SAVED_HOUSEHOLD_IDS,
  userHouseholdItem,
  V2_HOUSEHOLD_IDS,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import { createTestApiContext, pageResponse } from '@/tests/fixtures/api/v2UserMocks';

/** The person's saved household naming one stored household, as a household report's page looks it up. */
describe('ApiSavedHouseholdStore.findByHousehold', () => {
  test('given a saved household naming the stored household then it is answered, from one filtered read', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext('us');
    const requests = routeRequests(fetchMock, {
      'GET /v2/user-households': () => pageResponse([userHouseholdItem()]),
    });

    // When
    const found = await new ApiSavedHouseholdStore(context).findByHousehold(
      V2_HOUSEHOLD_IDS.FAMILY
    );

    // Then
    expect(found).toEqual(
      expect.objectContaining({
        id: SAVED_HOUSEHOLD_IDS.FAMILY,
        label: FAMILY_LABEL,
        householdId: V2_HOUSEHOLD_IDS.FAMILY,
      })
    );
    expect(requests).toHaveLength(1);
    expect(requests[0].query).toEqual(
      expect.objectContaining({ country_id: 'us', household_id: V2_HOUSEHOLD_IDS.FAMILY })
    );
  });

  test('given no saved household naming the stored household then none is answered', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext('us');
    const requests = routeRequests(fetchMock, {
      'GET /v2/user-households': () => pageResponse([]),
    });

    // When
    const found = await new ApiSavedHouseholdStore(context).findByHousehold(
      V2_HOUSEHOLD_IDS.RETIRED
    );

    // Then
    expect(requests.map((request) => request.query.household_id)).toEqual([
      V2_HOUSEHOLD_IDS.RETIRED,
    ]);
    expect(found).toBeNull();
  });
});
