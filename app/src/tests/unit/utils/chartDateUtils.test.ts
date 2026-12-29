import { describe, expect, it } from 'vitest';
import {
  emptyDates,
  expectedAllUniqueDates,
  expectedFilteredDates,
  getExpectedBoundaryDates,
  mixedValidInvalidDates,
  overlappingDates,
  sampleBaseDates,
  sampleReformDates,
} from '@/tests/fixtures/utils/chartDateUtilsMocks';
import {
  filterValidChartDates,
  getAllChartDates,
  getChartBoundaryDates,
} from '@/utils/chartDateUtils';

describe('chartDateUtils', () => {
  describe('filterValidChartDates', () => {
    it('should filter out invalid dates (0000-01-01)', () => {
      const result = filterValidChartDates(mixedValidInvalidDates);
      expect(result).toEqual(expectedFilteredDates);
    });

    it('should filter out dates >= CHART_DISPLAY_EXTENSION_DATE', () => {
      const result = filterValidChartDates(mixedValidInvalidDates);
      expect(result).not.toContain('2099-12-31');
      expect(result).not.toContain('2100-01-01');
    });

    it('should return empty array for empty input', () => {
      const result = filterValidChartDates([]);
      expect(result).toEqual([]);
    });

    it('should keep valid dates in range', () => {
      const validDates = ['2015-01-01', '2020-06-15', '2023-12-31'];
      const result = filterValidChartDates(validDates);
      expect(result).toEqual(validDates);
    });

    it('should handle all invalid dates', () => {
      const allInvalid = ['0000-01-01', '2099-12-31', '2100-01-01'];
      const result = filterValidChartDates(allInvalid);
      expect(result).toEqual([]);
    });
  });

  describe('getAllChartDates', () => {
    it('should combine base and reform dates', () => {
      const result = getAllChartDates(sampleBaseDates, sampleReformDates);
      expect(result).toEqual(expectedAllUniqueDates);
    });

    it('should remove duplicate dates', () => {
      const result = getAllChartDates(overlappingDates.base, overlappingDates.reform);
      // Should have unique dates only
      const uniqueCount = new Set([...overlappingDates.base, ...overlappingDates.reform]).size;
      expect(result.length).toBe(uniqueCount);
    });

    it('should sort dates chronologically', () => {
      const unsortedBase = ['2025-01-01', '2020-01-01'];
      const unsortedReform = ['2023-01-01', '2021-01-01'];
      const result = getAllChartDates(unsortedBase, unsortedReform);

      // Check if sorted
      for (let i = 1; i < result.length; i++) {
        expect(result[i] >= result[i - 1]).toBe(true);
      }
    });

    it('should handle empty base dates', () => {
      const result = getAllChartDates(emptyDates.base, sampleReformDates);
      expect(result).toEqual([...sampleReformDates].sort());
    });

    it('should handle empty reform dates', () => {
      const result = getAllChartDates(sampleBaseDates, emptyDates.reform);
      expect(result).toEqual([...sampleBaseDates].sort());
    });

    it('should handle both empty arrays', () => {
      const result = getAllChartDates(emptyDates.base, emptyDates.reform);
      expect(result).toEqual([]);
    });
  });

  describe('getChartBoundaryDates', () => {
    it('should return minDate as DEFAULT_CHART_START_DATE', () => {
      const result = getChartBoundaryDates();
      expect(result.minDate).toBe('2015-01-01');
    });

    it('should return maxDate as current year + 10 years', () => {
      const result = getChartBoundaryDates();
      const expected = getExpectedBoundaryDates();
      expect(result.maxDate).toBe(expected.maxDate);
    });

    it('should return consistent results on multiple calls', () => {
      const result1 = getChartBoundaryDates();
      const result2 = getChartBoundaryDates();

      expect(result1.minDate).toBe(result2.minDate);
      expect(result1.maxDate).toBe(result2.maxDate);
    });

    it('should return object with both minDate and maxDate', () => {
      const result = getChartBoundaryDates();

      expect(result).toHaveProperty('minDate');
      expect(result).toHaveProperty('maxDate');
      expect(typeof result.minDate).toBe('string');
      expect(typeof result.maxDate).toBe('string');
    });

    it('should return maxDate greater than minDate', () => {
      const result = getChartBoundaryDates();
      expect(result.maxDate > result.minDate).toBe(true);
    });
  });
});
