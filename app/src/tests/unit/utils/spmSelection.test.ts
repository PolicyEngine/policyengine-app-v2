import { describe, expect, test } from 'vitest';
import {
  COUNTY_SPM,
  NATIONAL_SPM,
  RESOLVED_CANONICAL_METADATA,
  RESOLVED_LEGACY_METADATA,
  SPM_TEST_YEAR,
  stateOnlyHousehold,
} from '@/tests/fixtures/spm/spmMocks';
import { getSPMSelectionError } from '@/utils/spmSelection';

describe('getSPMSelectionError', () => {
  test('given no threshold chosen then the message asks for a national or local one', () => {
    expect(
      getSPMSelectionError(stateOnlyHousehold(), SPM_TEST_YEAR, RESOLVED_CANONICAL_METADATA)
    ).toBe('Choose a national or local poverty threshold before calculating.');
  });

  test('given a local threshold without a county code then the message asks for the five digits', () => {
    expect(
      getSPMSelectionError(
        stateOnlyHousehold().withSPM(COUNTY_SPM),
        SPM_TEST_YEAR,
        RESOLVED_CANONICAL_METADATA
      )
    ).toBe("Enter your county's five-digit FIPS code to use a local poverty threshold.");
  });

  test('given a model version without thresholds then the message says it cannot use them', () => {
    expect(
      getSPMSelectionError(
        stateOnlyHousehold().withSPM(NATIONAL_SPM),
        SPM_TEST_YEAR,
        RESOLVED_LEGACY_METADATA
      )
    ).toBe("This version of the model can't use these thresholds.");
  });
});
