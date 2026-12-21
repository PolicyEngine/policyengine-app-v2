import type { Region } from '@/models/region';
import { UK_REGION_TYPES, US_REGION_TYPES } from '@/types/regionTypes';

export { US_REGION_TYPES, UK_REGION_TYPES };

/**
 * Region option for display in dropdowns
 */
export interface RegionOption {
  value: string;
  label: string;
  type:
    | (typeof US_REGION_TYPES)[keyof typeof US_REGION_TYPES]
    | (typeof UK_REGION_TYPES)[keyof typeof UK_REGION_TYPES];
  // Congressional district specific fields
  stateAbbreviation?: string;
  stateName?: string;
}

function getRegionCode(region: Region): string {
  return region.code;
}

function getRegionType(region: Region): string {
  return region.regionType;
}

/**
 * Get US states from either legacy metadata or canonical v2 region records.
 */
export function getUSStates(regions: Region[]): RegionOption[] {
  return regions
    .filter((region) => getRegionType(region) === US_REGION_TYPES.STATE)
    .map((r) => ({
      value: getRegionCode(r),
      label: r.label,
      type: US_REGION_TYPES.STATE,
    }));
}
