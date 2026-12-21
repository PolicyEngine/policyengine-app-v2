import { fromMetadataRegionEntry, type RegionRecord } from '@/models/region';
import type { MetadataRegionEntry } from '@/types/metadata';
import { US_REGION_TYPES } from '@/types/regionTypes';

// Test region values
export const TEST_REGIONS = {
  UK_CONSTITUENCY_PREFIXED: 'constituency/Sheffield Central',
  UK_CONSTITUENCY_DISPLAY: 'Sheffield Central',
  UK_COUNTRY_PREFIXED: 'country/england',
  UK_COUNTRY_DISPLAY: 'england',
  UK_LOCAL_AUTHORITY_PREFIXED: 'local_authority/Maidstone',
  UK_LOCAL_AUTHORITY_DISPLAY: 'Maidstone',
  US_STATE: 'state/ca',
  US_STATE_NY: 'state/ny',
  US_CONGRESSIONAL_DISTRICT: 'congressional_district/CA-01',
  UK_NATIONAL: 'uk',
  US_NATIONAL: 'us',
  // Legacy US region formats (without prefix)
  US_LEGACY_STATE_CODE: 'tx',
  US_LEGACY_CITY_CODE_NYC: 'nyc',
  US_LEGACY_STATE_CODE_CA: 'ca',
  // Place region formats
  US_PLACE_PATERSON_NJ: 'place/NJ-57000',
  US_PLACE_LAS_VEGAS_NV: 'place/NV-40000',
  US_PLACE_NYC: 'place/NY-51000',
} as const;

function adaptMetadataRegions(
  countryId: 'us' | 'uk',
  regions: MetadataRegionEntry[]
): RegionRecord[] {
  return regions.map((region) => fromMetadataRegionEntry(countryId, region));
}

const mockUSMetadataRegions: MetadataRegionEntry[] = [
  { name: 'us', label: 'the US', type: US_REGION_TYPES.NATIONAL },
  { name: 'state/ca', label: 'California', type: US_REGION_TYPES.STATE },
  { name: 'state/ny', label: 'New York', type: US_REGION_TYPES.STATE },
  { name: 'state/tx', label: 'Texas', type: US_REGION_TYPES.STATE },
  { name: 'state/fl', label: 'Florida', type: US_REGION_TYPES.STATE },
  {
    name: 'congressional_district/CA-01',
    label: "California's 1st congressional district",
    type: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    state_abbreviation: 'CA',
    state_name: 'California',
  },
  {
    name: 'congressional_district/CA-02',
    label: "California's 2nd congressional district",
    type: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    state_abbreviation: 'CA',
    state_name: 'California',
  },
  {
    name: 'congressional_district/NY-01',
    label: "New York's 1st congressional district",
    type: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    state_abbreviation: 'NY',
    state_name: 'New York',
  },
];

export const mockUSRegions: RegionRecord[] = adaptMetadataRegions('us', mockUSMetadataRegions);

export const mockUSRegionRecords: RegionRecord[] = [
  {
    id: 'region-us',
    countryId: 'us',
    code: 'us',
    label: 'the US',
    regionType: US_REGION_TYPES.NATIONAL,
    parentCode: null,
    filterField: null,
    filterValue: null,
    filterStrategy: null,
    requiresFilter: false,
    stateCode: null,
    stateName: null,
  },
  {
    id: 'region-us-ca',
    countryId: 'us',
    code: 'state/ca',
    label: 'California',
    regionType: US_REGION_TYPES.STATE,
    parentCode: 'us',
    filterField: null,
    filterValue: null,
    filterStrategy: null,
    requiresFilter: false,
    stateCode: 'CA',
    stateName: 'California',
  },
  {
    id: 'region-us-ny',
    countryId: 'us',
    code: 'state/ny',
    label: 'New York',
    regionType: US_REGION_TYPES.STATE,
    parentCode: 'us',
    filterField: null,
    filterValue: null,
    filterStrategy: null,
    requiresFilter: false,
    stateCode: 'NY',
    stateName: 'New York',
  },
  {
    id: 'region-us-ca-01',
    countryId: 'us',
    code: 'congressional_district/CA-01',
    label: "California's 1st congressional district",
    regionType: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    parentCode: 'state/ca',
    filterField: null,
    filterValue: null,
    filterStrategy: null,
    requiresFilter: false,
    stateCode: 'CA',
    stateName: 'California',
  },
  {
    id: 'region-us-ny-01',
    countryId: 'us',
    code: 'congressional_district/NY-01',
    label: "New York's 1st congressional district",
    regionType: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    parentCode: 'state/ny',
    filterField: null,
    filterValue: null,
    filterStrategy: null,
    requiresFilter: false,
    stateCode: 'NY',
    stateName: 'New York',
  },
  {
    id: 'region-us-place-nyc',
    countryId: 'us',
    code: 'place/NY-51000',
    label: 'New York City',
    regionType: US_REGION_TYPES.PLACE,
    parentCode: 'state/ny',
    filterField: 'place_fips',
    filterValue: '51000',
    filterStrategy: 'row_filter',
    requiresFilter: true,
    stateCode: 'NY',
    stateName: 'New York',
  },
  {
    id: 'region-us-place-paterson',
    countryId: 'us',
    code: 'place/NJ-57000',
    label: 'Paterson',
    regionType: US_REGION_TYPES.PLACE,
    parentCode: 'state/nj',
    filterField: 'place_fips',
    filterValue: '57000',
    filterStrategy: 'row_filter',
    requiresFilter: true,
    stateCode: 'NJ',
    stateName: 'New Jersey',
  },
];

// Expected region options after filtering
export const expectedUSStates = [
  { value: 'state/ca', label: 'California', type: US_REGION_TYPES.STATE },
  { value: 'state/ny', label: 'New York', type: US_REGION_TYPES.STATE },
  { value: 'state/tx', label: 'Texas', type: US_REGION_TYPES.STATE },
  { value: 'state/fl', label: 'Florida', type: US_REGION_TYPES.STATE },
];
