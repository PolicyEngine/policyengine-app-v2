import type { SavedHousehold } from '@/api/savedHouseholdStore';
import { CURRENT_YEAR } from '@/constants';
import type { Household } from '@/models/Household';
import { SAVED_FAMILY } from '@/tests/fixtures/api/savedHouseholdMocks';

/**
 * Fixtures for a new household's page. The model covers 2025 to 2027
 * (`seedDeductionMetadata`), and a new household starts in this year.
 */

/** The year a new household starts in. */
export const NEW_HOUSEHOLD_YEAR = Number(CURRENT_YEAR);

/** Another year the model covers, which the household is copied into. */
export const LATER_NEW_HOUSEHOLD_YEAR = NEW_HOUSEHOLD_YEAR + 1;

/** The name typed for the new household. */
export const NEW_HOUSEHOLD_NAME = 'Our new family';

/** What the builder's stand-in sets the first person's earnings to. */
export const NEW_HOUSEHOLD_EARNINGS = 40000;

/** The user-household association a save of the new household makes. */
export const SAVED_NEW_HOUSEHOLD_ID = '31313131-3131-4131-8131-313131313131';

/** The stored household (`/v2/households`) that save makes. */
export const STORED_NEW_HOUSEHOLD_ID = '32323232-3232-4232-8232-323232323232';

/** What the store answers for a save: the household as it was sent, under a new association. */
export function savedNewHousehold(household: Household, label: string): SavedHousehold {
  return {
    ...SAVED_FAMILY,
    id: SAVED_NEW_HOUSEHOLD_ID,
    label,
    householdId: STORED_NEW_HOUSEHOLD_ID,
    household: household.withId(STORED_NEW_HOUSEHOLD_ID),
  };
}

/**
 * Build's message for a US household on poverty thresholds that the model
 * can't use: a household that can't run.
 */
export const THRESHOLDS_REFUSED_MESSAGE = "This version of the model can't use these thresholds.";
