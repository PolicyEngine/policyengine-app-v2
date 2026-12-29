import { describe, expect, test } from 'vitest';
import {
  expectedUSStates,
  mockUSRegionRecords,
  mockUSRegions,
} from '@/tests/fixtures/utils/regionStrategiesMocks';
import { US_REGION_TYPES } from '@/types/regionTypes';
import { getUSStates } from '@/utils/regionStrategies';

describe('regionStrategies', () => {
  describe('getUSStates', () => {
    test('given US regions then returns states excluding national entry', () => {
      // Given
      const regions = mockUSRegions;

      // When
      const result = getUSStates(regions);

      // Then
      expect(result).toEqual(expectedUSStates);
      expect(result).not.toContainEqual(expect.objectContaining({ value: 'us' }));
    });

    test('given US regions then returns states with type field', () => {
      // Given
      const regions = mockUSRegions;

      // When
      const result = getUSStates(regions);

      // Then
      expect(result.every((r) => r.type === US_REGION_TYPES.STATE)).toBe(true);
    });

    test('given empty regions then returns empty array', () => {
      // Given
      const regions: typeof mockUSRegions = [];

      // When
      const result = getUSStates(regions);

      // Then
      expect(result).toEqual([]);
    });

    test('given v2 region records then returns canonical state options', () => {
      // When
      const result = getUSStates(mockUSRegionRecords);

      // Then
      expect(result).toEqual([
        { value: 'state/ca', label: 'California', type: US_REGION_TYPES.STATE },
        { value: 'state/ny', label: 'New York', type: US_REGION_TYPES.STATE },
      ]);
    });
  });
});
