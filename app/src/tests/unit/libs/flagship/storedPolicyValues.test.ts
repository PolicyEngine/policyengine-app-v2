import { describe, expect, test } from 'vitest';
import { FOREVER } from '@/constants';
import {
  indexingOfProvision,
  readStoredPeriod,
  readStoredValue,
} from '@/libs/flagship/storedPolicyValues';
import {
  CPI_GROWTH_SETTINGS,
  CPI_INDEXING,
  CPI_U_PATH,
  INDEXED_CHANGE,
  RESUMED_CHANGE,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';

describe('readStoredPeriod', () => {
  test.each([
    ['two days', '2026-01-01.2027-12-31', '2026-01-01', '2027-12-31'],
    ['no end', '2026-01-01.onward', '2026-01-01', FOREVER],
    ['the far end the app writes', '2026-01-01.2100-12-31', '2026-01-01', FOREVER],
    [
      "a later far end, such as the simulation service's",
      '2026-01-01.2200-12-31',
      '2026-01-01',
      FOREVER,
    ],
    ['a single day', '2026-07-01', '2026-07-01', FOREVER],
    ['a month', '2026-07', '2026-07-01', FOREVER],
    ['a bare year', '2026', '2026-01-01', FOREVER],
    ['dates without leading zeros', '2026-1-1.2027-3-5', '2026-01-01', '2027-03-05'],
  ])(
    'given a key with %s then it gives its first and last day',
    (_form, key, startDate, endDate) => {
      expect(readStoredPeriod(key)).toEqual({ startDate, endDate });
    }
  );

  test.each(['', 'ETERNITY', 'year:2026:2', '2026-01-01.', '.2027-12-31', '2026-13-01', 'forever'])(
    'given the key "%s" then it cannot be read',
    (key) => {
      expect(() => readStoredPeriod(key)).toThrow(`Invalid date range format: ${key}`);
    }
  );
});

describe('readStoredValue', () => {
  test.each([
    ['a number', 18000],
    ['a switch', false],
    ['an amount left to a formula', null],
    ['a list', ['CA', 'NY']],
    ['an object without a `value`', { threshold: 1, rate: 0.1 }],
  ])('given %s then it is the value itself', (_kind, stored) => {
    expect(readStoredValue(stored)).toEqual({ value: stored });
  });

  test('given a value with its indexing then it gives both', () => {
    expect(readStoredValue({ value: 18000, indexing: CPI_INDEXING })).toEqual({
      value: 18000,
      indexing: CPI_INDEXING,
    });
  });

  test.each([
    ['left out', { value: 18000 }],
    ['null', { value: 18000, indexing: null }],
  ])('given a value whose indexing is %s then it is a plain value', (_state, stored) => {
    expect(readStoredValue(stored)).toEqual({ value: 18000 });
  });

  test('given a value with a setting core does not have then it cannot be read', () => {
    expect(() => readStoredValue({ value: 18000, uprating: CPI_INDEXING })).toThrow('uprating');
  });
});

describe('indexingOfProvision', () => {
  const withIndexing = (indexing: unknown, change = {}) =>
    ({ ...INDEXED_CHANGE, ...change, indexing }) as typeof INDEXED_CHANGE;

  test('given a change that is not indexed then it has no settings', () => {
    expect(indexingOfProvision({ ...INDEXED_CHANGE, indexing: undefined })).toBeNull();
  });

  test("given an indexed change then its settings have Build's names", () => {
    expect(indexingOfProvision(INDEXED_CHANGE)).toEqual(CPI_GROWTH_SETTINGS);
  });

  test.each([
    ['downwards', 'down'],
    ['upwards', 'up'],
    ['nearest', 'nearest'],
  ])('given rounding %s then Build rounds %s', (type, growthRound) => {
    expect(
      indexingOfProvision(withIndexing({ ...CPI_INDEXING, rounding: { type, interval: 25 } }))
    ).toMatchObject({ growthRound, growthRoundTo: 25 });
  });

  test("given no index or growth timing then core's defaults apply", () => {
    // Core: at current law's rate, from the change's own year, from the year after it.
    expect(
      indexingOfProvision(
        withIndexing({ rounding: CPI_INDEXING.rounding }, { startDate: '2027-07-01' })
      )
    ).toEqual({
      growth: 'current_law',
      growthBase: 2027,
      growthStart: 2028,
      growthRoundTo: 50,
      growthRound: 'down',
    });
  });

  test("given core's defaults written out, or a date as the base, then they read the same", () => {
    expect(
      indexingOfProvision(
        withIndexing({
          index: { parameter: CPI_U_PATH },
          grow_from: { base: { period: '2026-01-01', value: 18000, first_year: 2028 } },
          rounding: { type: 'downwards', interval: 50, halves: null, applies_to: 'amount' },
          limits: null,
        })
      )
    ).toEqual(CPI_GROWTH_SETTINGS);
  });

  test('given a part that resumes after another value then it states the amount and years it grew from', () => {
    expect(indexingOfProvision(RESUMED_CHANGE)).toEqual(CPI_GROWTH_SETTINGS);
  });

  test.each([
    ['another day to read the index', { index: { parameter: CPI_U_PATH, read: { month: 9 } } }],
    ['another day the values start', { index: { values_start: { month: 10, day: 1 } } }],
    ['a lowest value', { limits: { minimum: 'base' } }],
    [
      'halves to the even multiple',
      { rounding: { type: 'nearest', interval: 50, halves: 'even' } },
    ],
    [
      'rounding of the increase',
      { rounding: { type: 'downwards', interval: 50, applies_to: 'increase' } },
    ],
    ['growth from the previous value', { grow_from: 'previous_value' }],
    ['growth from the previous rounded value', { grow_from: 'previous_rounded_value' }],
    ['no rounding', { rounding: null }],
    ['a rounding with no type', { rounding: { interval: 50 } }],
    ['a rounding with no interval', { rounding: { type: 'downwards' } }],
    ['an unknown rounding type', { rounding: { type: 'sideways', interval: 50 } }],
    ['an unknown setting', { smoothing: true }],
    ['a base amount that is not its value', { grow_from: { base: { value: 17000 } } }],
    ['a first year it already covers', { grow_from: { base: { first_year: 2026 } } }],
    [
      'a base year after its first year',
      { grow_from: { base: { period: 2028, first_year: 2028 } } },
    ],
  ])('given %s then the change cannot be read', (_part, part) => {
    expect(() => indexingOfProvision(withIndexing({ ...CPI_INDEXING, ...part }))).toThrow(
      'Cannot read how a value is indexed'
    );
  });

  test('given an indexed value that is not a number then the change cannot be read', () => {
    expect(() => indexingOfProvision(withIndexing(CPI_INDEXING, { value: true }))).toThrow(
      'Cannot read how a value is indexed'
    );
  });
});
