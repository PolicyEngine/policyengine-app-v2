import { describe, expect, test } from 'vitest';
import { householdSummary } from '@/components/flagship/household/savedHouseholdDisplay';
import { Household } from '@/models/Household';

describe('householdSummary', () => {
  test('given ages and a state stored without a year then the summary counts them', () => {
    // Given: API v2 can hold a value without a year, which the app's own type leaves out.
    const withoutYears = Household.fromAppInput({
      ...Household.fromV1CreationPayload({
        country_id: 'us',
        data: {
          people: {
            you: { age: 39 as unknown as Record<string, number> },
            'your first dependent': { age: 10 as unknown as Record<string, number> },
          },
          households: {
            'your household': {
              members: ['you', 'your first dependent'],
              state_name: 'NY' as unknown as Record<string, string>,
            },
          },
        },
      }).toJSON(),
      year: 2026,
    });

    // Then
    expect(householdSummary(withoutYears, 'us')).toBe('Single · 1 child · New York');
  });
});
