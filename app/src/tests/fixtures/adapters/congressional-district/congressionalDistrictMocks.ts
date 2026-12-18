import { fromMetadataRegionEntry, type Region } from '@/models/region';
import type { MetadataRegionEntry } from '@/types/metadata';
import { UK_REGION_TYPES, US_REGION_TYPES } from '@/types/regionTypes';

function adaptMetadataRegions(countryId: 'us' | 'uk', regions: MetadataRegionEntry[]): Region[] {
  return regions.map((region) => fromMetadataRegionEntry(countryId, region));
}

const MOCK_METADATA_REGIONS: MetadataRegionEntry[] = [
  {
    name: 'us',
    label: 'United States',
    type: US_REGION_TYPES.NATIONAL,
  },
  {
    name: 'CA',
    label: 'California',
    type: US_REGION_TYPES.STATE,
  },
  {
    name: 'AL-01',
    label: "Alabama's 1st congressional district",
    type: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    state_abbreviation: 'AL',
    state_name: 'Alabama',
  },
  {
    name: 'CA-52',
    label: "California's 52nd congressional district",
    type: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    state_abbreviation: 'CA',
    state_name: 'California',
  },
  {
    name: 'NY-12',
    label: "New York's 12th congressional district",
    type: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    state_abbreviation: 'NY',
    state_name: 'New York',
  },
  {
    name: 'TX-28',
    label: "Texas's 28th congressional district",
    type: US_REGION_TYPES.CONGRESSIONAL_DISTRICT,
    state_abbreviation: 'TX',
    state_name: 'Texas',
  },
];

export const MOCK_REGIONS: Region[] = adaptMetadataRegions('us', MOCK_METADATA_REGIONS);

/**
 * Mock regions with non-US types mixed in (for filtering tests)
 */
const MOCK_MIXED_METADATA_REGIONS: MetadataRegionEntry[] = [
  ...MOCK_METADATA_REGIONS,
  {
    name: 'uk',
    label: 'United Kingdom',
    type: UK_REGION_TYPES.NATIONAL,
  },
  {
    name: 'Westminster North',
    label: 'Westminster North',
    type: UK_REGION_TYPES.CONSTITUENCY,
  },
];

export const MOCK_MIXED_REGIONS: Region[] = [
  ...MOCK_REGIONS,
  ...adaptMetadataRegions('uk', MOCK_MIXED_METADATA_REGIONS.slice(MOCK_METADATA_REGIONS.length)),
];

/** A state's districts, as its own run returns them. */
export const UTAH_DISTRICTS = [
  {
    district: 'UT-01',
    average_household_income_change: 120,
    relative_household_income_change: 0.004,
  },
  {
    district: 'UT-02',
    average_household_income_change: 80,
    relative_household_income_change: 0.003,
  },
];

export const WYOMING_DISTRICTS = [
  {
    district: 'WY-00', // Backend bug: should be WY-01
    average_household_income_change: 500,
    relative_household_income_change: 0.03,
  },
];

export const WYOMING_DISTRICTS_NORMALIZED = [{ ...WYOMING_DISTRICTS[0], district: 'WY-01' }];

/** The districts the region metadata lists for Utah, Wyoming and Texas. */
export const EXPECTED_DISTRICT_IDS = ['UT-01', 'UT-02', 'WY-01', 'TX-01', 'TX-02'];

/** The same states as the state runs name them. */
export const WYOMING_REGION = 'state/wy';
export const TEXAS_REGION = 'state/tx';
