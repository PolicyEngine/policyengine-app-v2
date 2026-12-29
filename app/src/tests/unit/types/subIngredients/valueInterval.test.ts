import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  CPI_INDEXING,
  HELD_IN_2028,
  INDEXED_CHANGE,
  RESUMED_CHANGE,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import {
  MOCK_VALUE_INTERVAL,
  MOCK_VALUE_INTERVAL_2,
  MOCK_VALUE_INTERVAL_3,
  MOCK_VALUE_INTERVALS,
} from '@/tests/fixtures/types/valueIntervalMocks';
import { effectiveIntervals, ValueIntervalCollection } from '@/types/subIngredients/valueInterval';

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

  describe('given a time zone whose clocks change', () => {
    afterEach(() => vi.unstubAllEnvs());

    test('then a value ends the day before one that starts the next day', () => {
      // Given: clocks in New York go back on 1 November 2026
      vi.stubEnv('TZ', 'America/New_York');

      // When
      const collection = new ValueIntervalCollection({ '2015-01-01': 1500, '2026-11-02': 2200 });

      // Then
      expect(collection.getIntervals()[0].endDate).toBe('2026-11-01');
    });

    test('then a value that resumes starts the day after the one that interrupts it', () => {
      // Given: clocks in New York go forward on 8 March 2026
      vi.stubEnv('TZ', 'America/New_York');
      const collection = new ValueIntervalCollection({ '2015-01-01': 1500 });

      // When
      collection.addInterval({ startDate: '2026-01-01', endDate: '2026-03-08', value: 2200 });

      // Then
      expect(collection.getIntervals()[2].startDate).toBe('2026-03-09');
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

    test('given an indexed value beside its own start value then keeps both, and its indexing', () => {
      // Given
      const held = { startDate: '2024-01-01', endDate: '2025-12-31', value: 18000 };
      const collection = new ValueIntervalCollection();

      // When
      collection.addInterval(held);
      collection.addInterval(INDEXED_CHANGE);

      // Then
      expect(collection.getIntervals()).toEqual([held, INDEXED_CHANGE]);
    });

    test('given a value inside the dates of an indexed one then the later part states what it grew from', () => {
      // Given
      const collection = new ValueIntervalCollection([INDEXED_CHANGE]);

      // When
      collection.addInterval(HELD_IN_2028);

      // Then
      expect(collection.getIntervals()).toEqual([
        { ...INDEXED_CHANGE, endDate: '2027-12-31' },
        HELD_IN_2028,
        RESUMED_CHANGE,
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
});

describe('effectiveIntervals', () => {
  const interrupted = [{ ...INDEXED_CHANGE, endDate: '2027-12-31' }, HELD_IN_2028, RESUMED_CHANGE];

  test('given a value inside the dates of an indexed one then the later part states what it grew from', () => {
    expect(effectiveIntervals([INDEXED_CHANGE, HELD_IN_2028])).toEqual(interrupted);
  });

  test('given ranges that do not overlap then they stay as they are', () => {
    expect(effectiveIntervals(interrupted)).toEqual(interrupted);
  });

  test("given an indexed value without a base then the later part grew from the value's own year", () => {
    const { grow_from: _base, ...ownYear } = CPI_INDEXING;

    const parts = effectiveIntervals([{ ...INDEXED_CHANGE, indexing: ownYear }, HELD_IN_2028]);

    expect(parts[2].indexing?.grow_from).toEqual({
      base: { period: 2026, value: 18000, first_year: 2027 },
    });
  });
});
