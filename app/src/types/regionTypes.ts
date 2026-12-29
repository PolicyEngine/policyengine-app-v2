/**
 * Centralized region type definitions for US and UK
 * These values are used both in the UI and match the API metadata
 */

/**
 * US region types - used as prefixes in region names and scope selection
 */
export const US_REGION_TYPES = {
  NATIONAL: 'national',
  STATE: 'state',
  CONGRESSIONAL_DISTRICT: 'congressional_district',
  PLACE: 'place',
} as const;

/**
 * UK region types - used as prefixes in region names and scope selection
 */
export const UK_REGION_TYPES = {
  NATIONAL: 'national',
  COUNTRY: 'country',
  CONSTITUENCY: 'constituency',
  LOCAL_AUTHORITY: 'local_authority',
} as const;
