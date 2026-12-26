import type {
  AppHouseholdInputData,
  HouseholdFieldValue,
  HouseholdScalar,
} from '@/models/household/appTypes';

export const APP_CODEC_YEAR = 2026;
export const APP_CODEC_PREVIOUS_YEAR = 2025;
export const APP_CODEC_HOUSEHOLD_NAME = 'your household';

/** Los Angeles County, California: state 06, county 037. As a number it loses its zero. */
export const LOS_ANGELES_COUNTY_FIPS_NUMBER = 6037;
export const LOS_ANGELES_COUNTY_FIPS = '06037';

/** A census tract GEOID in Los Angeles County: 11 characters, state, county, tract. */
export const LOS_ANGELES_TRACT_GEOID_NUMBER = 6037291300;
export const LOS_ANGELES_TRACT_GEOID = '06037291300';

/** A census block GEOID in that tract: 15 characters, the tract GEOID and a block. */
export const LOS_ANGELES_BLOCK_GEOID_NUMBER = 60372913002020;
export const LOS_ANGELES_BLOCK_GEOID = '060372913002020';

/** California's state FIPS code, a numeric household input the codec leaves alone. */
export const CALIFORNIA_STATE_FIPS_NUMBER = 6;

/** The largest number the codec accepts for each id: one nine per character of the code. */
export const LARGEST_COUNTY_FIPS_NUMBER = 99999;
export const LARGEST_TRACT_GEOID_NUMBER = 99999999999;
export const LARGEST_BLOCK_GEOID_NUMBER = 999999999999999;

/** The smallest number the codec accepts for any of these ids. */
export const SMALLEST_GEOGRAPHY_ID_NUMBER = 1;

export interface ZeroPaddedGeographyField {
  variableName: string;
  /** The number of characters in the field's code. */
  width: number;
  /** The largest number the codec accepts for the field. */
  largest: number;
  /** The code the number 1 is sent as. */
  smallestCode: string;
  /** The code the largest number is sent as. */
  largestCode: string;
}

/** Each zero-padded geography variable, with the codes its two endpoint numbers are sent as. */
export const ZERO_PADDED_GEOGRAPHY_FIELDS: ZeroPaddedGeographyField[] = [
  {
    variableName: 'county_fips',
    width: 5,
    largest: LARGEST_COUNTY_FIPS_NUMBER,
    smallestCode: '00001',
    largestCode: '99999',
  },
  {
    variableName: 'tract_geoid',
    width: 11,
    largest: LARGEST_TRACT_GEOID_NUMBER,
    smallestCode: '00000000001',
    largestCode: '99999999999',
  },
  {
    variableName: 'block_geoid',
    width: 15,
    largest: LARGEST_BLOCK_GEOID_NUMBER,
    smallestCode: '000000000000001',
    largestCode: '999999999999999',
  },
];

export interface GeographyIdCase {
  label: string;
  value: HouseholdScalar;
  sent: string;
}

/** Numeric county FIPS codes and the five-character codes they are sent as. */
export const NUMERIC_COUNTY_FIPS_CASES: GeographyIdCase[] = [
  { label: 'Autauga County, Alabama, the lowest county code', value: 1001, sent: '01001' },
  {
    label: 'Los Angeles County, California',
    value: LOS_ANGELES_COUNTY_FIPS_NUMBER,
    sent: LOS_ANGELES_COUNTY_FIPS,
  },
  { label: 'the largest five-digit number', value: LARGEST_COUNTY_FIPS_NUMBER, sent: '99999' },
];

export interface NumericGeographyIdCase {
  variableName: string;
  value: number;
}

/** One numeric id for each zero-padded geography variable. */
export const NUMERIC_GEOGRAPHY_ID_CASES: NumericGeographyIdCase[] = [
  { variableName: 'county_fips', value: LOS_ANGELES_COUNTY_FIPS_NUMBER },
  { variableName: 'tract_geoid', value: LOS_ANGELES_TRACT_GEOID_NUMBER },
  { variableName: 'block_geoid', value: LOS_ANGELES_BLOCK_GEOID_NUMBER },
];

export interface InvalidGeographyIdCase {
  label: string;
  value: HouseholdScalar;
}

/** Values that name no county FIPS code. */
export const INVALID_COUNTY_FIPS_VALUES: InvalidGeographyIdCase[] = [
  { label: 'zero', value: 0 },
  { label: 'a negative number', value: -LOS_ANGELES_COUNTY_FIPS_NUMBER },
  { label: 'a fractional number', value: 6037.5 },
  { label: 'NaN', value: Number.NaN },
  { label: 'infinity', value: Number.POSITIVE_INFINITY },
  { label: 'a six-digit number', value: 100000 },
  { label: 'a boolean', value: true },
];

/** Values that name no census tract GEOID. */
export const INVALID_TRACT_GEOID_VALUES: InvalidGeographyIdCase[] = [
  { label: 'zero', value: 0 },
  { label: 'a negative number', value: -LOS_ANGELES_TRACT_GEOID_NUMBER },
  { label: 'a fractional number', value: 6037291300.5 },
  { label: 'a twelve-digit number', value: 100000000000 },
];

/** Values that name no census block GEOID. */
export const INVALID_BLOCK_GEOID_VALUES: InvalidGeographyIdCase[] = [
  { label: 'zero', value: 0 },
  { label: 'a negative number', value: -LOS_ANGELES_BLOCK_GEOID_NUMBER },
  { label: 'a fractional number', value: 60372913002020.5 },
  { label: 'a sixteen-digit number', value: 1000000000000000 },
];

/** The error a household's geography id throws when it names no code. */
export function geographyIdError(
  variableName: string,
  largest: number,
  value: HouseholdScalar
): Error {
  const field = `Household input.households.${APP_CODEC_HOUSEHOLD_NAME}.${variableName}`;
  const rule = `must be a string or a whole number from 1 to ${largest}`;

  return new Error(`${field} in ${APP_CODEC_YEAR} ${rule}, not ${value}`);
}

/** A one-person US household whose household group holds a single variable. */
export function usHouseholdInputWith(
  variableName: string,
  value: HouseholdFieldValue
): AppHouseholdInputData {
  return {
    people: { you: { age: { [APP_CODEC_YEAR]: 40 } } },
    households: {
      [APP_CODEC_HOUSEHOLD_NAME]: { members: ['you'], [variableName]: value },
    },
  };
}
