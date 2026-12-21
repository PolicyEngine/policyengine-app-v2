/**
 * Test fixtures for regionTypes
 */

// Expected US region type values
export const EXPECTED_US_REGION_TYPES = {
  NATIONAL: 'national',
  STATE: 'state',
  CONGRESSIONAL_DISTRICT: 'congressional_district',
  PLACE: 'place',
} as const;

// Expected UK region type values
export const EXPECTED_UK_REGION_TYPES = {
  NATIONAL: 'national',
  COUNTRY: 'country',
  CONSTITUENCY: 'constituency',
  LOCAL_AUTHORITY: 'local_authority',
} as const;
