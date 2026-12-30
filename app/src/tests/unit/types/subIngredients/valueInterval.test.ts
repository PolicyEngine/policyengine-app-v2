import { describe, expect, test, vi } from 'vitest';
import { FOREVER } from '@/constants';
import {
  MOCK_VALUE_INTERVAL,
  MOCK_VALUE_INTERVAL_2,
  MOCK_VALUE_INTERVAL_3,
  MOCK_VALUE_INTERVALS,
} from '@/tests/fixtures/types/valueIntervalMocks';
import { ValueIntervalCollection } from '@/types/subIngredients/valueInterval';

describe('ValueIntervalCollection', () => {
  describe('Construction from Array', () => {
    test('given array of ValueInterval objects then creates collection', () => {
      // Given
      const intervals = MOCK_VALUE_INTERVALS;

      // When
      const collection = new ValueIntervalCollection(intervals);

      // Then
      expect(collection.getIntervals()).toEqual(intervals);
      expect(collection.getIntervals()).toHaveLength(3);
    });

    test('given array then spreads into new array to avoid reference issues', () => {
      // Given
      const originalIntervals = [MOCK_VALUE_INTERVAL, MOCK_VALUE_INTERVAL_2];

      // When
      const collection = new ValueIntervalCollection(originalIntervals);

      // Then - Should be different array instance (spread creates new array)
      expect(collection.getIntervals()).toEqual(originalIntervals);
      expect(collection.getIntervals()).not.toBe(originalIntervals);
    });

    test('given empty array then creates empty collection', () => {
      // Given
      const intervals: any[] = [];

      // When
      const collection = new ValueIntervalCollection(intervals);

      // Then
      expect(collection.getIntervals()).toEqual([]);
      expect(collection.getIntervals()).toHaveLength(0);
    });
  });

  describe('Proxy/Reference Safety', () => {
    test('given array passed to constructor then does not maintain reference', () => {
      // Given
      const originalArray = [MOCK_VALUE_INTERVAL, MOCK_VALUE_INTERVAL_2];

      // When
      const collection = new ValueIntervalCollection(originalArray);

      // Modify original array
      originalArray.push(MOCK_VALUE_INTERVAL_3);

      // Then - Collection should not be affected by mutation of original array
      expect(collection.getIntervals()).toHaveLength(2);
      expect(originalArray).toHaveLength(3);
    });

    test('given collection intervals modified externally then does not affect internal state', () => {
      // Given
      const originalArray = [MOCK_VALUE_INTERVAL, MOCK_VALUE_INTERVAL_2];
      const collection = new ValueIntervalCollection(originalArray);

      // When - Get intervals and modify them
      const intervals = collection.getIntervals();
      intervals.push(MOCK_VALUE_INTERVAL_3);

      // Then - Internal state should not be affected (getIntervals returns a copy)
      expect(collection.getIntervals()).toHaveLength(2);
      expect(intervals).toHaveLength(3);
    });

    test('given constructor receives Immer draft then spreads to avoid Proxy reference', () => {
      // Given - Simulate an Immer-like object (though this is just a plain object for testing)
      const draftLikeArray = [MOCK_VALUE_INTERVAL, MOCK_VALUE_INTERVAL_2];

      // When
      const collection = new ValueIntervalCollection(draftLikeArray);

      // Then - Should create a new array, not keep reference to draft
      const result = collection.getIntervals();
      expect(result).toEqual(draftLikeArray);
      expect(result).not.toBe(draftLikeArray); // Different array instances
    });
  });

  describe('Construction from ValueIntervalCollection', () => {
    test('given another ValueIntervalCollection then creates copy', () => {
      // Given
      const original = new ValueIntervalCollection(MOCK_VALUE_INTERVALS);

      // When
      const copy = new ValueIntervalCollection(original);

      // Then
      expect(copy.getIntervals()).toEqual(original.getIntervals());
    });
  });

  describe('Edge Cases', () => {
    test('given single interval then stores correctly', () => {
      // Given
      const singleInterval = [MOCK_VALUE_INTERVAL];

      // When
      const collection = new ValueIntervalCollection(singleInterval);

      // Then
      expect(collection.getIntervals()).toHaveLength(1);
      expect(collection.getIntervals()[0]).toEqual(MOCK_VALUE_INTERVAL);
    });

    test('given adjacent intervals holding equal lists then merges them', () => {
      // Given: equal lists held as separate arrays
      const collection = new ValueIntervalCollection([
        { startDate: '2026-01-01', endDate: '2026-12-31', value: ['ssi', 'tanf'] },
      ]);

      // When
      collection.addInterval({
        startDate: '2027-01-01',
        endDate: '2027-12-31',
        value: ['ssi', 'tanf'],
      });

      // Then
      expect(collection.getIntervals()).toEqual([
        { startDate: '2026-01-01', endDate: '2027-12-31', value: ['ssi', 'tanf'] },
      ]);
    });

    test('given adjacent intervals holding different lists then keeps both', () => {
      // Given
      const collection = new ValueIntervalCollection([
        { startDate: '2026-01-01', endDate: '2026-12-31', value: ['ssi', 'tanf'] },
      ]);

      // When
      collection.addInterval({ startDate: '2027-01-01', endDate: '2027-12-31', value: ['ssi'] });

      // Then
      expect(collection.getIntervals()).toHaveLength(2);
    });

    test('given no input then creates empty collection', () => {
      // When
      const collection = new ValueIntervalCollection();

      // Then
      expect(collection.getIntervals()).toEqual([]);
      expect(collection.getIntervals()).toHaveLength(0);
    });
  });

  test('builds 1,200 unsorted monthly intervals without rechecking earlier months', () => {
    const monthDate = (month: number, day: number) =>
      new Date(Date.UTC(1920, month, day)).toISOString().slice(0, 10);
    const expected = Array.from({ length: 1200 }, (_, month) => ({
      startDate: monthDate(month, 1),
      endDate: month === 1199 ? FOREVER : monthDate(month + 1, 0),
      value: month,
    }));
    const values = Object.fromEntries(
      expected.map(({ startDate, value }) => [startDate, value]).reverse()
    );
    const collection = new ValueIntervalCollection();
    const overlaps = vi.spyOn(collection, 'handleIntervalOverlap' as never);

    collection.addValuesList(values);

    expect(collection.getIntervals()).toEqual(expected);
    expect(overlaps.mock.calls.length).toBeLessThanOrEqual(expected.length);
  });

  test('merges equal lists through leap day and keeps the final value open', () => {
    const collection = new ValueIntervalCollection({
      '2024-03-01': ['ssi'],
      '2024-01-01': ['tanf'],
      '2024-02-01': ['tanf'],
    });
    expect(collection.getIntervals()).toEqual([
      { startDate: '2024-01-01', endDate: '2024-02-29', value: ['tanf'] },
      { startDate: '2024-03-01', endDate: FOREVER, value: ['ssi'] },
    ]);
  });

  test('inserts a history into an existing interval and retains its earlier portion', () => {
    const collection = new ValueIntervalCollection({ '2024-01-01': 1 });
    collection.addValuesList({ '2024-04-01': 3, '2024-03-01': 2 });
    expect(collection.getIntervals()).toEqual([
      { startDate: '2024-01-01', endDate: '2024-02-29', value: 1 },
      { startDate: '2024-03-01', endDate: '2024-03-31', value: 2 },
      { startDate: '2024-04-01', endDate: FOREVER, value: 3 },
    ]);
  });

  test('validates date format and interval boundaries on a fresh history', () => {
    expect(() => new ValueIntervalCollection({ '2024-1-01': 1 })).toThrow('Invalid date format');
    expect(() => new ValueIntervalCollection({ [FOREVER]: 1 })).toThrow('Invalid interval');
  });
});
