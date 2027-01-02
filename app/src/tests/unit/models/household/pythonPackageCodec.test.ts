import { describe, expect, test } from 'vitest';
import { buildV1CreateEnvelopeFromAppInput } from '@/models/household/appCodec';
import type { HouseholdFieldValue } from '@/models/household/appTypes';
import { buildPythonPackageHouseholdDataFromAppInput } from '@/models/household/pythonPackageCodec';
import {
  APP_CODEC_HOUSEHOLD_NAME,
  APP_CODEC_PREVIOUS_YEAR,
  APP_CODEC_YEAR,
  CALIFORNIA_STATE_FIPS_NUMBER,
  geographyIdError,
  INVALID_BLOCK_GEOID_VALUES,
  INVALID_COUNTY_FIPS_VALUES,
  INVALID_TRACT_GEOID_VALUES,
  LARGEST_BLOCK_GEOID_NUMBER,
  LARGEST_COUNTY_FIPS_NUMBER,
  LARGEST_TRACT_GEOID_NUMBER,
  LOS_ANGELES_BLOCK_GEOID,
  LOS_ANGELES_BLOCK_GEOID_NUMBER,
  LOS_ANGELES_COUNTY_FIPS,
  LOS_ANGELES_COUNTY_FIPS_NUMBER,
  LOS_ANGELES_TRACT_GEOID,
  LOS_ANGELES_TRACT_GEOID_NUMBER,
  NUMERIC_COUNTY_FIPS_CASES,
  NUMERIC_GEOGRAPHY_ID_CASES,
  usHouseholdInputWith,
} from '@/tests/fixtures/models/household/appCodecMocks';

function sentPythonPackageValue(variableName: string, value: HouseholdFieldValue) {
  const householdData = buildPythonPackageHouseholdDataFromAppInput({
    countryId: 'us',
    householdData: usHouseholdInputWith(variableName, value),
    year: APP_CODEC_YEAR,
  });

  return householdData.households?.[APP_CODEC_HOUSEHOLD_NAME][variableName];
}

function sentV1Value(variableName: string, value: HouseholdFieldValue) {
  const envelope = buildV1CreateEnvelopeFromAppInput({
    countryId: 'us',
    householdData: usHouseholdInputWith(variableName, value),
    year: APP_CODEC_YEAR,
  });

  return envelope.data.households?.[APP_CODEC_HOUSEHOLD_NAME][variableName];
}

describe('buildPythonPackageHouseholdDataFromAppInput county FIPS codes', () => {
  test.each(NUMERIC_COUNTY_FIPS_CASES)(
    'given $label as a number then it is sent as $sent',
    ({ value, sent }) => {
      expect(sentPythonPackageValue('county_fips', value)).toEqual({ [APP_CODEC_YEAR]: sent });
    }
  );

  test('given a numeric county in two years then both years are sent padded', () => {
    expect(
      sentPythonPackageValue('county_fips', {
        [APP_CODEC_PREVIOUS_YEAR]: LOS_ANGELES_COUNTY_FIPS_NUMBER,
        [APP_CODEC_YEAR]: LOS_ANGELES_COUNTY_FIPS_NUMBER,
      })
    ).toEqual({
      [APP_CODEC_PREVIOUS_YEAR]: LOS_ANGELES_COUNTY_FIPS,
      [APP_CODEC_YEAR]: LOS_ANGELES_COUNTY_FIPS,
    });
  });

  test('given a county code as text then it is sent as written', () => {
    expect(sentPythonPackageValue('county_fips', LOS_ANGELES_COUNTY_FIPS)).toEqual({
      [APP_CODEC_YEAR]: LOS_ANGELES_COUNTY_FIPS,
    });
  });

  test('given no county for the year then the null is sent', () => {
    expect(sentPythonPackageValue('county_fips', { [APP_CODEC_YEAR]: null })).toEqual({
      [APP_CODEC_YEAR]: null,
    });
  });

  test.each(INVALID_COUNTY_FIPS_VALUES)(
    'given $label as the county then building the payload throws',
    ({ value }) => {
      expect(() => sentPythonPackageValue('county_fips', value)).toThrow(
        geographyIdError('county_fips', LARGEST_COUNTY_FIPS_NUMBER, value)
      );
    }
  );
});

describe('buildPythonPackageHouseholdDataFromAppInput census tract and block GEOIDs', () => {
  test('given a numeric tract GEOID then it is sent as the 11-character code', () => {
    expect(sentPythonPackageValue('tract_geoid', LOS_ANGELES_TRACT_GEOID_NUMBER)).toEqual({
      [APP_CODEC_YEAR]: LOS_ANGELES_TRACT_GEOID,
    });
  });

  test('given a numeric block GEOID then it is sent as the 15-character code', () => {
    expect(sentPythonPackageValue('block_geoid', LOS_ANGELES_BLOCK_GEOID_NUMBER)).toEqual({
      [APP_CODEC_YEAR]: LOS_ANGELES_BLOCK_GEOID,
    });
  });

  test.each(INVALID_TRACT_GEOID_VALUES)(
    'given $label as the tract GEOID then building the payload throws',
    ({ value }) => {
      expect(() => sentPythonPackageValue('tract_geoid', value)).toThrow(
        geographyIdError('tract_geoid', LARGEST_TRACT_GEOID_NUMBER, value)
      );
    }
  );

  test.each(INVALID_BLOCK_GEOID_VALUES)(
    'given $label as the block GEOID then building the payload throws',
    ({ value }) => {
      expect(() => sentPythonPackageValue('block_geoid', value)).toThrow(
        geographyIdError('block_geoid', LARGEST_BLOCK_GEOID_NUMBER, value)
      );
    }
  );
});

describe('buildPythonPackageHouseholdDataFromAppInput other numeric household inputs', () => {
  test('given a numeric state FIPS code then it is sent as the number', () => {
    expect(sentPythonPackageValue('state_fips', CALIFORNIA_STATE_FIPS_NUMBER)).toEqual({
      [APP_CODEC_YEAR]: CALIFORNIA_STATE_FIPS_NUMBER,
    });
  });
});

describe('buildPythonPackageHouseholdDataFromAppInput and the v1 payload', () => {
  test.each(NUMERIC_GEOGRAPHY_ID_CASES)(
    'given $variableName as a number then both payloads send the same code',
    ({ variableName, value }) => {
      expect(sentPythonPackageValue(variableName, value)).toEqual(sentV1Value(variableName, value));
    }
  );
});

describe('free text household inputs', () => {
  for (const send of [sentPythonPackageValue, sentV1Value]) {
    test(`${send.name} omits blank years and keeps stored nulls and other years`, () => {
      const previous = { [APP_CODEC_PREVIOUS_YEAR]: '02139' };
      expect(send('zip_code', { [APP_CODEC_YEAR]: '' })).toBeUndefined();
      expect(send('zip_code', { ...previous, [APP_CODEC_YEAR]: '' })).toEqual(previous);
      const stored = { ...previous, [APP_CODEC_YEAR]: null };
      expect(send('zip_code', stored)).toEqual(stored);
    });
  }
});
