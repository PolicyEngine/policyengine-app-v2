import {
  APP_CODEC_HOUSEHOLD_NAME,
  geographyIdError,
  LARGEST_TRACT_GEOID_NUMBER,
} from '@/tests/fixtures/models/household/appCodecMocks';
import { SPM_TEST_YEAR } from '@/tests/fixtures/spm/spmMocks';
import { reviewHousehold } from '@/tests/fixtures/spm/spmReviewMocks';
import type { PopulationStateProps } from '@/types/pathwayState';

/** Zero names no census tract, so the household codec refuses to send it. */
export const UNSENDABLE_TRACT_GEOID = 0;

/** A household that passes the builder's checks but holds a tract GEOID the codec refuses. */
export const householdWithUnsendableTractGeoid = reviewHousehold.setGroupVariableAtYear(
  'households',
  APP_CODEC_HOUSEHOLD_NAME,
  'tract_geoid',
  SPM_TEST_YEAR,
  UNSENDABLE_TRACT_GEOID
);

/** The pathway state that opens the builder on that household. */
export const populationWithUnsendableTractGeoid: PopulationStateProps = {
  type: 'household',
  household: householdWithUnsendableTractGeoid,
  geography: null,
  label: householdWithUnsendableTractGeoid.label,
};

/** The codec's error for that tract GEOID, which the builder shows as a save error. */
export const UNSENDABLE_TRACT_GEOID_ERROR = geographyIdError(
  'tract_geoid',
  LARGEST_TRACT_GEOID_NUMBER,
  UNSENDABLE_TRACT_GEOID
);
