import { describe, expect, test } from 'vitest';
import { catalogRegionCode } from '@/libs/flagship/catalogRegions';
import type { MetadataRegionEntry } from '@/types/metadata';

/** The UK regions the v2 model catalog lists: each named by its catalog code. */
const UK_CATALOG_REGIONS: MetadataRegionEntry[] = [
  { name: 'uk', label: 'the UK', type: 'national' },
  { name: 'country/wales', label: 'Wales', type: 'country' },
  { name: 'constituency/E14001063', label: 'Sheffield Central', type: 'constituency' },
  { name: 'constituency/W07000081', label: 'Cardiff West', type: 'constituency' },
  { name: 'local_authority/E08000019', label: 'Sheffield', type: 'local_authority' },
];

const US_CATALOG_REGIONS: MetadataRegionEntry[] = [
  { name: 'us', label: 'the US', type: 'national' },
  { name: 'state/ca', label: 'California', type: 'state' },
];

describe('catalogRegionCode', () => {
  test('given no region then it is the catalog national region', () => {
    expect(catalogRegionCode(undefined, 'uk', UK_CATALOG_REGIONS)).toBe('uk');
  });

  test('given the country itself then it is the catalog national region', () => {
    expect(catalogRegionCode('us', 'us', US_CATALOG_REGIONS)).toBe('us');
  });

  test('given a catalog code then it is sent as it is', () => {
    expect(catalogRegionCode('constituency/E14001063', 'uk', UK_CATALOG_REGIONS)).toBe(
      'constituency/E14001063'
    );
    expect(catalogRegionCode('state/ca', 'us', US_CATALOG_REGIONS)).toBe('state/ca');
  });

  test('given a constituency by its v1 name then it is sent by its ONS code', () => {
    expect(catalogRegionCode('constituency/Sheffield Central', 'uk', UK_CATALOG_REGIONS)).toBe(
      'constituency/E14001063'
    );
  });

  test('given a local authority by its v1 name then it is sent by its ONS code', () => {
    expect(catalogRegionCode('local_authority/Sheffield', 'uk', UK_CATALOG_REGIONS)).toBe(
      'local_authority/E08000019'
    );
  });

  test('given a v1 name of the other kind then it does not match across kinds', () => {
    expect(catalogRegionCode('local_authority/Sheffield Central', 'uk', UK_CATALOG_REGIONS)).toBe(
      'local_authority/Sheffield Central'
    );
  });

  test('given a region the catalog does not list then it is sent as it is, for the API to refuse', () => {
    expect(catalogRegionCode('constituency/Nowhere', 'uk', UK_CATALOG_REGIONS)).toBe(
      'constituency/Nowhere'
    );
  });

  test('given a catalog without a national region then the national code is the country', () => {
    expect(catalogRegionCode(undefined, 'us', [])).toBe('us');
  });
});
