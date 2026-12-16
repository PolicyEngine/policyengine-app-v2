import { describe, expect, test } from 'vitest';
import { Household } from '@/models/Household';
import {
  COUNTY_SPM,
  householdInState,
  LOS_ANGELES_COUNTY,
  NATIONAL_SPM,
  NEW_YORK_COUNTY,
  RESOLVED_CANONICAL_METADATA,
  RESOLVED_LEGACY_METADATA,
  SPM_COUNTY_SELECTION_MESSAGE,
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

  test('given a local threshold without a county then the message asks for the state and county', () => {
    expect(
      getSPMSelectionError(
        stateOnlyHousehold().withSPM(COUNTY_SPM),
        SPM_TEST_YEAR,
        RESOLVED_CANONICAL_METADATA
      )
    ).toBe(SPM_COUNTY_SELECTION_MESSAGE);
  });

  test("given a local threshold with a county outside the household's state then the county is asked for again", () => {
    // Given
    const withCounty = (stateCode: string) =>
      householdInState(stateCode)
        .withSPM(COUNTY_SPM)
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county_fips',
          SPM_TEST_YEAR,
          LOS_ANGELES_COUNTY.fips
        );

    // Then
    expect(
      getSPMSelectionError(
        withCounty(NEW_YORK_COUNTY.state),
        SPM_TEST_YEAR,
        RESOLVED_CANONICAL_METADATA
      )
    ).toBe(SPM_COUNTY_SELECTION_MESSAGE);
    expect(
      getSPMSelectionError(
        withCounty(LOS_ANGELES_COUNTY.state),
        SPM_TEST_YEAR,
        RESOLVED_CANONICAL_METADATA
      )
    ).toBeNull();
  });

  test('given a local threshold with a county but no state then the county is taken, as before the county list', () => {
    // Given
    const household = Household.starter('us', SPM_TEST_YEAR)
      .withSPM(COUNTY_SPM)
      .setGroupVariableAtYear(
        'households',
        'your household',
        'county_fips',
        SPM_TEST_YEAR,
        LOS_ANGELES_COUNTY.fips
      );

    // Then
    expect(getSPMSelectionError(household, SPM_TEST_YEAR, RESOLVED_CANONICAL_METADATA)).toBeNull();
    expect(
      getSPMSelectionError(
        Household.starter('us', SPM_TEST_YEAR).withSPM(COUNTY_SPM),
        SPM_TEST_YEAR,
        RESOLVED_CANONICAL_METADATA
      )
    ).toBe(SPM_COUNTY_SELECTION_MESSAGE);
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
