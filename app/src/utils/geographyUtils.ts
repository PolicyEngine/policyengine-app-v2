import { isCountryId } from '@/libs/countries';
import { getCountryDisplayName } from '@/models/geography';
import { normalizeRegionCode } from '@/models/region';
import type { Geography } from '@/types/ingredients/Geography';
import { UK_REGION_TYPES } from '@/types/regionTypes';

/**
 * Extracts the UK region type from a Geography object based on its geographyId.
 * Returns the region type constant or null if not a UK geography.
 *
 * @param geography - The Geography object to analyze
 * @returns The UK region type ('national', 'country', 'constituency', 'local_authority') or null
 */
export function getUKRegionTypeFromGeography(
  geography: Geography
): (typeof UK_REGION_TYPES)[keyof typeof UK_REGION_TYPES] | null {
  if (geography.countryId !== 'uk') {
    return null;
  }

  const geographyId = normalizeRegionCode('uk', geography.geographyId);

  // National: geographyId equals country code
  if (geographyId === 'uk') {
    return UK_REGION_TYPES.NATIONAL;
  }

  // Check prefixes for subnational types
  if (geographyId.startsWith('country/')) {
    return UK_REGION_TYPES.COUNTRY;
  }

  if (geographyId.startsWith('constituency/')) {
    return UK_REGION_TYPES.CONSTITUENCY;
  }

  if (geographyId.startsWith('local_authority/')) {
    return UK_REGION_TYPES.LOCAL_AUTHORITY;
  }

  return null;
}

/**
 * Checks if a Geography represents a UK local-level region (constituency or local authority).
 * These regions should not display constituency/local authority maps.
 *
 * @param geography - The Geography object to check
 * @returns true if it's a constituency or local authority, false otherwise
 */
export function isUKLocalLevelGeography(geography: Geography): boolean {
  const regionType = getUKRegionTypeFromGeography(geography);
  return (
    regionType === UK_REGION_TYPES.CONSTITUENCY || regionType === UK_REGION_TYPES.LOCAL_AUTHORITY
  );
}

/**
 * Checks if a UK region code, e.g. "constituency/Bedford", is a constituency
 * or local authority: the same rule as isUKLocalLevelGeography, for a code.
 *
 * @param regionCode - The region as the API takes it; empty or "uk" for the UK
 * @returns true if it's a constituency or local authority, false otherwise
 */
export function isUKLocalLevelRegion(regionCode: string | null | undefined): boolean {
  if (!regionCode) {
    return false;
  }
  return isUKLocalLevelGeography({
    id: `uk-${regionCode}`,
    countryId: 'uk',
    scope: 'subnational',
    geographyId: regionCode,
  });
}

export function getCountryLabel(countryCode: string): string {
  return isCountryId(countryCode) ? getCountryDisplayName(countryCode) : 'Unknown country';
}

export function getRegionType(countryCode: string): 'state' | 'constituency' {
  return countryCode === 'us' ? 'state' : 'constituency';
}
