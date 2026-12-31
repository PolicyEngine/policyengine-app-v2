/**
 * The dates and values a policy stores, read into the app's intervals, and
 * written back.
 *
 * Every reader of a stored policy (API v1's `policy_json`, API v2's
 * `parameter_values`, a tracked bill's reform) goes through here, so that
 * each accepts what policyengine-core accepts. A key or a value in a form
 * this does not know throws: the page then says the policy's changes could
 * not be loaded, instead of showing a wrong value.
 */
import { FOREVER } from '@/constants';
import type { ProvisionGrowthSettings } from '@/libs/flagship/reportGrowthSettings';
import type { PolicyParameterValue } from '@/types/metadata/policyMetadata';
import {
  byStartDate,
  type ValueIndexing,
  type ValueInterval,
} from '@/types/subIngredients/valueInterval';

/** What core writes in a date key for a value with no end date. */
const NO_END = 'onward';

/** A stored date as YYYY-MM-DD: "2026" and "2026-1-1" are 2026-01-01. Null when it is no date. */
function fullDay(text: string): string | null {
  const [, year, month = '1', day = '1'] =
    /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?(?:T.*)?$/.exec(text) ?? [];
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const moment = Date.parse(`${date}T00:00:00Z`);
  // A day its month lacks, such as 30 February, reads as one in the next month.
  return !Number.isNaN(moment) && new Date(moment).toISOString().startsWith(date) ? date : null;
}

/**
 * A stored date key's first and last day: "start.end", "start.onward", or a
 * single date, which core reads as from that day on. A value with no end, or
 * with one in 2100 or later, which core treats alike, ends at FOREVER.
 */
export function readStoredPeriod(key: string): Pick<ValueInterval, 'startDate' | 'endDate'> {
  const [start, end = NO_END, ...rest] = key.split('.');
  const startDate = fullDay(start);
  const endDate = end === NO_END ? FOREVER : fullDay(end);
  if (!startDate || !endDate || rest.length > 0) {
    throw new Error(`Invalid date range format: ${key}. Expected format: "YYYY-MM-DD.YYYY-MM-DD"`);
  }
  return { startDate, endDate: endDate > FOREVER ? FOREVER : endDate };
}

/**
 * A stored value and how it is indexed, if it is. Core stores an indexed
 * value as `{value, indexing}`; any object without a `value` is a value
 * itself.
 */
export function readStoredValue(stored: unknown): { value: unknown; indexing?: ValueIndexing } {
  if (typeof stored !== 'object' || stored === null || !Object.hasOwn(stored, 'value')) {
    return { value: stored };
  }
  const { value, indexing, ...unknownSettings } = stored as Record<string, unknown>;
  const unknownNames = Object.keys(unknownSettings);
  if (unknownNames.length > 0) {
    throw new Error(`Cannot read a value with ${unknownNames.join(', ')}`);
  }
  return indexing === undefined || indexing === null
    ? { value }
    : { value, indexing: indexing as ValueIndexing };
}

/** A dated value as a policy stores it: with its indexing, when it has one. */
export function storedValueOf({
  value,
  indexing,
}: Pick<ValueInterval, 'value' | 'indexing'>): PolicyParameterValue {
  return indexing ? { value, indexing } : value;
}

/** One stored dated value as the app keeps it; its indexing must be one the app can show. */
export function readStoredInterval(
  key: string,
  stored: unknown,
  /** Types the value, such as by the parameter's metadata. */
  typed: (value: unknown) => PolicyParameterValue = (value) => value as PolicyParameterValue
): ValueInterval {
  const { value, indexing } = readStoredValue(stored);
  const interval = {
    ...readStoredPeriod(key),
    value: typed(value),
    ...(indexing && { indexing }),
  };
  indexingOfProvision(interval);
  return interval;
}

/**
 * A parameter's stored dated values, `{date key: value}`, in the order they
 * start. Core applies them so, a later one replacing an earlier one's days,
 * and API v1's database keeps no order: it gives shorter keys first, such as
 * "2028-01-01.onward" before "2026-01-01.2030-12-31".
 */
export function readStoredIntervals(
  storedByDate: Record<string, unknown>,
  typed?: (value: unknown) => PolicyParameterValue
): ValueInterval[] {
  return Object.entries(storedByDate)
    .map(([key, stored]) => readStoredInterval(key, stored, typed))
    .sort(byStartDate);
}

function refuseIndexing(problem: string): never {
  throw new Error(`Cannot read how a value is indexed: ${problem}`);
}

/** A part of an `indexing`, whose keys must all be among `keys`; empty when it is left out. */
function indexingPart(
  part: unknown,
  name: string,
  keys: readonly string[]
): Record<string, unknown> {
  if (part === undefined || part === null) {
    return {};
  }
  if (typeof part !== 'object' || Array.isArray(part)) {
    return refuseIndexing(`${name} is ${JSON.stringify(part)}`);
  }
  // A key set to null is one left out.
  const stated = Object.fromEntries(Object.entries(part).filter(([, setting]) => setting !== null));
  const unknownKeys = Object.keys(stated).filter((key) => !keys.includes(key));
  return unknownKeys.length > 0 ? refuseIndexing(`${name} has ${unknownKeys.join(', ')}`) : stated;
}

const ROUND_MODES: Record<string, ProvisionGrowthSettings['growthRound']> = {
  downwards: 'down',
  upwards: 'up',
  nearest: 'nearest',
};

/** The year a base period is in: a year, or a date in it. Undefined when it is neither. */
const periodYear = (period: unknown): number | undefined => {
  const day =
    typeof period === 'number' || typeof period === 'string' ? fullDay(String(period)) : null;
  return day ? Number(day.slice(0, 4)) : undefined;
};

/**
 * How a dated value is indexed, in the names of Build's settings; null when
 * it is not indexed. What its `indexing` leaves out takes core's default:
 * current law's rate, from the value's own year, from the year after it.
 * A `growthStart` in or before the value's own year means that `value` is the
 * amount it grew from, not its value on its first day.
 *
 * Throws when it has a setting Build has no control for (another day to read
 * the index, a lowest value, growth from the year before), when it does not
 * state its rounding in full, or when core would refuse it.
 */
export function indexingOfProvision(
  interval: Pick<ValueInterval, 'startDate' | 'value' | 'indexing'>
): Required<ProvisionGrowthSettings> | null {
  const { startDate, value, indexing } = interval;
  if (!indexing) {
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return refuseIndexing(`its value is ${JSON.stringify(value)}`);
  }
  const parts = indexingPart(indexing, 'indexing', ['index', 'grow_from', 'rounding', 'limits']);
  const index = indexingPart(parts.index, 'index', ['parameter']);
  const growFrom = indexingPart(parts.grow_from, 'grow_from', ['base']);
  const base = indexingPart(growFrom.base, 'grow_from.base', ['period', 'value', 'first_year']);
  const rounding = indexingPart(parts.rounding, 'rounding', [
    'type',
    'interval',
    'halves',
    'applies_to',
  ]);
  indexingPart(parts.limits, 'limits', []);

  const { parameter = 'current_law' } = index;
  if (typeof parameter !== 'string' || parameter === '') {
    return refuseIndexing(`index.parameter is ${JSON.stringify(parameter)}`);
  }

  const startYear = Number(startDate.slice(0, 4));
  const { first_year: firstYear = startYear + 1, period = startYear } = base;
  const baseYear = periodYear(period);
  // A value can have grown before it starts only where the base states the
  // amount: that is the part of an indexed value after another one's dates.
  const grownBeforeStart = Number(firstYear) <= startYear;
  if (
    typeof firstYear !== 'number' ||
    !Number.isInteger(firstYear) ||
    (grownBeforeStart && base.value === undefined)
  ) {
    return refuseIndexing(`grow_from.base.first_year is ${JSON.stringify(firstYear)}`);
  }
  if (baseYear === undefined || baseYear >= firstYear) {
    return refuseIndexing(`grow_from.base.period is ${JSON.stringify(period)}`);
  }
  // Core takes a base amount only when it is the value itself.
  if (
    base.value !== undefined &&
    !(Math.abs(Number(base.value) - value) <= 1e-9 * Math.abs(value))
  ) {
    return refuseIndexing(`grow_from.base.value is ${JSON.stringify(base.value)}`);
  }

  const { type, interval: roundTo, halves = 'up', applies_to: appliesTo = 'amount' } = rounding;
  const round = typeof type === 'string' ? ROUND_MODES[type] : undefined;
  if (
    !round ||
    typeof roundTo !== 'number' ||
    !(roundTo > 0) ||
    halves !== 'up' ||
    appliesTo !== 'amount'
  ) {
    return refuseIndexing(`rounding is ${JSON.stringify(rounding)}`);
  }

  return {
    growth: parameter,
    growthStart: firstYear,
    growthBase: baseYear,
    growthRoundTo: roundTo,
    growthRound: round,
  };
}
