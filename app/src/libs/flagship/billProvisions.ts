import { intervalValueAt, type BillChange, type TrackedBillProvision } from '@/api/billFeed';
import { isAlreadyCurrentLaw, lawValuesFrom } from '@/libs/flagship/billMetrics';
import { indexedModeSettings, storedIndexedValues } from '@/libs/flagship/reportProvenance';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { valuesByYear } from '@/libs/flagship/uprating';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';
import { formatLabelParts, getHierarchicalLabels } from '@/utils/parameterLabels';

/** A bill's dated values, an indexed one as its value in each year. The tracker's bills are US bills. */
function datedValuesByYear(
  path: string,
  intervals: ValueInterval[],
  parameters: ParameterMetadataCollection | null | undefined
): ValueInterval[] {
  return valuesByYear(path, intervals, parameters ?? {}, 'us');
}

/** The value current law gives a parameter on a date. */
function lawValueOn(values: Record<string, unknown> | undefined | null, date: string): unknown {
  return lawValuesFrom(values, date, date)[0];
}

/** The value the tracker compared a provision with in the run year, when it stored it. */
function scoredBaseline(intervals: ValueInterval[] | undefined, date: string): unknown {
  if (!intervals || intervals.length === 0) {
    return undefined;
  }
  const inRunYear = intervalValueAt(intervals, date);
  return inRunYear === undefined ? intervals[0].value : inRunYear;
}

/**
 * A tracked bill's provisions as report provisions: each keeps every
 * dated value the bill sets, and reads against the law in effect when
 * the bill's run year starts — not today's, which for a bill from 2027
 * can differ (an indexed amount, a scheduled rate cut).
 *
 * A bill that is already law (`priorLaw`) reads against the law the
 * tracker compared it with instead: today's values include the bill, so
 * they say nothing about what it changed. The tracker's values also
 * stand in where the model's metadata lacks a parameter.
 */
export function billReportProvisions(
  provisions: TrackedBillProvision[],
  parameters: ParameterMetadataCollection | null | undefined,
  year: number,
  { priorLaw = false }: { priorLaw?: boolean } = {}
): RunReportProvision[] {
  const runStart = `${year}-01-01`;
  return provisions.map((provision) => {
    const metadata = parameters?.[provision.path];
    const intervals =
      provision.intervals && datedValuesByYear(provision.path, provision.intervals, parameters);
    const baselineIntervals =
      provision.baselineIntervals &&
      datedValuesByYear(provision.path, provision.baselineIntervals, parameters);
    const inRunYear = intervals && intervalValueAt(intervals, runStart);
    const scored = scoredBaseline(baselineIntervals, runStart);
    const law = lawValueOn(metadata?.values, runStart);
    // The tracker's baseline, where it is what the bill reads against.
    const fromTracker = (priorLaw && scored !== undefined) || law === undefined;
    return {
      path: provision.path,
      breadcrumb:
        metadata && parameters
          ? formatLabelParts(getHierarchicalLabels(provision.path, parameters))
          : (provision.fallbackBreadcrumb ?? provision.path),
      unit: metadata?.unit ?? null,
      baselineValue: fromTracker ? scored : law,
      value: inRunYear === undefined ? provision.value : inRunYear,
      ...(provision.intervals && {
        intervals,
        ...storedIndexedValues(provision.intervals),
        ...indexedModeSettings(provision.intervals, metadata),
      }),
      // Kept by date, so each of the bill's dated values reads against its own.
      ...(fromTracker && baselineIntervals && { baselineIntervals }),
    };
  });
}

/**
 * Whether today's law already has every value the bill sets, from its
 * run year on — an enacted bill. Each dated value is checked against the
 * law over its own dates, so a one-year change that matches that year's
 * law counts, and a bill that freezes a value current law schedules to
 * change does not. Nor does an indexed value whose index isn't loaded, as
 * its later years are not known.
 */
export function billAlreadyCurrentLaw(
  provisions: TrackedBillProvision[],
  parameters: ParameterMetadataCollection | null | undefined,
  year: number
): boolean {
  const runStart = `${year}-01-01`;
  const scored = provisions.map((provision) => ({
    provision,
    lawByDate: parameters?.[provision.path]?.values,
    // Dates before the run year are not scored.
    intervals:
      provision.intervals &&
      datedValuesByYear(provision.path, provision.intervals, parameters).filter(
        (interval) => interval.endDate >= runStart
      ),
  }));
  if (scored.some(({ intervals }) => intervals?.some((interval) => interval.indexing))) {
    return false;
  }
  return isAlreadyCurrentLaw(
    scored.flatMap(({ provision, lawByDate, intervals }) =>
      intervals
        ? intervals.map((interval) => {
            const from = interval.startDate > runStart ? interval.startDate : runStart;
            return {
              value: interval.value,
              lawValues: lawValuesFrom(lawByDate, from, interval.endDate),
            };
          })
        : [{ value: provision.value, lawValues: lawValuesFrom(lawByDate, runStart) }]
    )
  );
}

/** A write-up value read as one number, with the rounding its digits allow. */
interface WriteUpNumber {
  value: number;
  /** How far the true value can lie from the written one: half its last digit. */
  tolerance: number;
  /** Whether the text has its own sign ("+1%", "−0.25%"). */
  signed: boolean;
}

/**
 * A write-up value that is one plain number — "4.45%", "$2,000", "-0.5".
 * Anything else (words, ranges, several values) reads as nothing.
 */
function writeUpNumber(text: string): WriteUpNumber | undefined {
  const match = text.trim().match(/^([-−+]?)\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*%?$/);
  if (!match) {
    return undefined;
  }
  const [, sign, whole, decimals = ''] = match;
  const magnitude = Number(`${whole.replace(/,/g, '')}.${decimals || '0'}`);
  return {
    value: sign === '-' || sign === '−' ? -magnitude : magnitude,
    tolerance: 0.5 * 10 ** -decimals.length,
    signed: sign !== '',
  };
}

/**
 * Whether a tracker change's parameter, which can hold a placeholder
 * ("main.{filing_status}[7].rate"), names this path.
 */
export function changeNamesPath(parameter: string, path: string): boolean {
  const pattern = parameter
    .split(/\{[^}]+\}/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^.]+');
  return new RegExp(`^${pattern}$`).test(path);
}

/** A stored value as a write-up can give it: as stored, or as a percent either way. */
const writtenForms = (value: number) => [value, value * 100, value / 100];

/**
 * Whether a bill's run would score the law before the bill instead of the
 * bill: the stored parameters hold the write-up's "before" value and none
 * of its "after" value (a tracker row with its reform and baseline
 * swapped, as UT SB60's is).
 *
 * A change is checked against the provisions it names, all of them
 * together (one filing status can hold the written value), or against a
 * bill's only provision when the write-up has one change. A change that
 * cannot be paired, that is not two plain numbers, or whose "after" is a
 * step ("+1%" from "4%") is not checked. A written value agrees with a
 * stored one as written or as a percent ("4.45%" is 0.0445), within the
 * write-up's rounding. A value in other units ("$1,000" a year for 83.33
 * a month) agrees with neither, so it flags nothing. An indexed value is
 * checked by its value in each year, which needs its index in `parameters`.
 */
export function billScoresOtherThanWriteUp(
  provisions: Array<Pick<TrackedBillProvision, 'path' | 'value' | 'intervals'>>,
  changes: BillChange[] | undefined,
  parameters?: ParameterMetadataCollection | null
): boolean {
  if (!changes || changes.length === 0) {
    return false;
  }
  return changes.some((change) => {
    const before = writeUpNumber(change.before);
    const after = writeUpNumber(change.after);
    if (!before || !after || (after.signed && !before.signed)) {
      return false;
    }
    const described = change.parameter
      ? provisions.filter((provision) => changeNamesPath(change.parameter!, provision.path))
      : provisions.length === 1 && changes.length === 1
        ? provisions
        : [];
    const dated = described.map((provision) =>
      provision.intervals
        ? datedValuesByYear(provision.path, provision.intervals, parameters)
        : [{ value: provision.value, indexing: undefined }]
    );
    if (dated.flat().some((interval) => interval.indexing)) {
      return false;
    }
    const scored = dated
      .flat()
      .map((interval) => interval.value)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const holds = (written: WriteUpNumber) =>
      scored.some((value) =>
        writtenForms(value).some(
          (form) =>
            Math.abs(form - written.value) <=
            written.tolerance + 1e-9 * Math.max(1, Math.abs(written.value))
        )
      );
    return holds(before) && !holds(after);
  });
}
