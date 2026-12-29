import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Stack, Text } from '@/components/ui';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import {
  isEditableCurrentLaw,
  provisionIntervals,
  sameParameterValue,
  yearReadDate,
} from '@/libs/draftReform';
import { onwardLabel, periodLabel, reportProvisionName } from '@/libs/flagship/draftLabels';
import {
  currentLawLists,
  listsFromYear,
  nameListOrigin,
  nameListOriginAt,
  nameListOriginNames,
} from '@/libs/flagship/nameList';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import type { RootState } from '@/store';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { ValueInterval, ValueIntervalCollection } from '@/types/subIngredients/valueInterval';
import { isNameList } from '@/utils/parameterValues';
import { DRAFT_LIST_WORDS } from './reform/draftListEditor';
import ParameterValueRows, {
  ParameterValueRowsSkeleton,
  type ParameterValueBlock,
} from './reform/ParameterValueRows';

/**
 * A provision set over several periods edits each period's value, on its
 * own dates, rather than one value over all of them.
 */
export function periodsOf(provision: RunReportProvision) {
  return (provision.intervals?.length ?? 0) > 1 ? provision.intervals! : null;
}

/**
 * Current law for a list on a period's start, which its checklist shows:
 * the parameter's own history, or the report's recorded current law.
 */
function periodBaseline(
  values: Record<string, any> | undefined,
  startDate: string,
  fallback: unknown
): unknown {
  return (
    (values ? new ValueIntervalCollection(values).getValueAtDate(startDate) : undefined) ?? fallback
  );
}

/**
 * A list's dated values for the run: what its checklists wrote, or, where
 * they wrote none (every name ticked back), current law's lists over the
 * same dates. A run reads no dated values as the provision's one value
 * from the current year on, which would send the report's list again.
 */
function listIntervalsToSend(
  written: ValueInterval[],
  values: Record<string, any> | undefined,
  from: string,
  to: string,
  fallback: unknown
): ValueInterval[] {
  if (written.length > 0) {
    return written;
  }
  const currentLaw = currentLawLists(values, from, to, fallback);
  return currentLaw.length > 0
    ? currentLaw
    : [{ startDate: from, endDate: to, value: fallback as ValueInterval['value'] }];
}

/** No dated growth: a value set from one year on no longer grows as the old one did. */
const NO_GROWTH = {
  storedIntervals: undefined,
  growth: undefined,
  growthStart: undefined,
  growthBase: undefined,
  growthRoundTo: undefined,
  growthRound: undefined,
} as const;

/**
 * The Adjust panel's editable rows over a report's provisions (its
 * reform's changes, or its model assumptions): each one's value, or each
 * period's, as edited here, and which are removed.
 */
export function useAdjustRows(provisions: RunReportProvision[]) {
  // Current law's dated values, which a list's change is written over.
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [rowValues, setValues] = useState<Record<string, any>>(() =>
    Object.fromEntries(provisions.map((provision) => [provision.path, provision.value]))
  );
  const [periodValues, setPeriodValues] = useState<Record<string, any[]>>(() =>
    Object.fromEntries(
      provisions.flatMap((provision) => {
        const periods = periodsOf(provision);
        return periods ? [[provision.path, periods.map((period) => period.value)]] : [];
      })
    )
  );
  const periodChanged = (provision: RunReportProvision) => {
    const periods = periodsOf(provision);
    return (
      !!periods &&
      periods.some(
        (period, index) => !sameParameterValue(periodValues[provision.path]?.[index], period.value)
      )
    );
  };
  const active = provisions.filter((provision) => !removed.has(provision.path));

  /**
   * The rows as the panel has them. A value edited here holds from
   * 1 January of the report's year on, over whatever dated values come
   * before it (as Build's inline edit sets it): left on the provision's
   * old dates, or on the current year's, the run would miss the edit.
   * A list's checklist writes its change as Build's does (`listsFromYear`):
   * from 1 January of the report's year on, or over its period.
   */
  const adjusted = (runYear: number | undefined, countryId: string): RunReportProvision[] =>
    active.map((provision) => {
      // A changed list keeps the report's lists, which Build gives back.
      const origin = provision.listOrigin ?? nameListOrigin(provision);
      const keptNames = origin ? { listOrigin: origin } : {};
      const values = parameters?.[provision.path]?.values;
      const periods = periodsOf(provision);
      if (periods) {
        if (!periodChanged(provision)) {
          return { ...provision };
        }
        const written = periods.reduce<ValueInterval[]>((sofar, period, index) => {
          const value = periodValues[provision.path][index];
          if (sameParameterValue(value, period.value)) {
            return sofar;
          }
          if (isNameList(value)) {
            return listsFromYear({
              intervals: sofar,
              values,
              baseline: periodBaseline(values, period.startDate, provision.baselineValue),
              ticked: value,
              from: period.startDate,
              to: period.endDate,
            });
          }
          return sofar.map((interval) =>
            interval.startDate === period.startDate ? { ...interval, value } : interval
          );
        }, periods);
        const intervals = listIntervalsToSend(
          written,
          values,
          periods[0].startDate,
          periods[periods.length - 1].endDate,
          provision.baselineValue
        );
        const inYear = new ValueIntervalCollection(intervals).getValueAtDate(
          yearReadDate(runYear ?? CURRENT_YEAR, countryId)
        );
        return {
          ...provision,
          value: inYear ?? provision.value,
          intervals,
          ...NO_GROWTH,
          ...keptNames,
        };
      }
      const value = rowValues[provision.path];
      if (sameParameterValue(value, provision.value)) {
        return { ...provision };
      }
      if (isNameList(value)) {
        const from = `${runYear ?? CURRENT_YEAR}-01-01`;
        const intervals = listIntervalsToSend(
          listsFromYear({
            intervals: provisionIntervals(provision),
            values,
            baseline: provision.baselineValue,
            ticked: value,
            from,
            to: FOREVER,
          }),
          values,
          from,
          FOREVER,
          provision.baselineValue
        );
        const inYear = new ValueIntervalCollection(intervals).getValueAtDate(
          yearReadDate(runYear ?? CURRENT_YEAR, countryId)
        );
        return {
          ...provision,
          value: inYear ?? provision.baselineValue,
          intervals,
          ...NO_GROWTH,
          ...keptNames,
        };
      }
      const schedule = new ValueIntervalCollection(provisionIntervals(provision));
      schedule.addInterval({
        startDate: `${runYear ?? CURRENT_YEAR}-01-01`,
        endDate: FOREVER,
        value,
      });
      return {
        ...provision,
        value,
        intervals: schedule.getIntervals(),
        ...NO_GROWTH,
        ...keptNames,
      };
    });

  return {
    provisions,
    active,
    removed,
    remove: (path: string) => setRemoved((current) => new Set([...current, path])),
    restoreAll: () => setRemoved(new Set()),
    values: rowValues,
    setValue: (path: string, value: unknown) =>
      setValues((current) => ({ ...current, [path]: value })),
    periodValues,
    setPeriodValue: (path: string, index: number, value: unknown) =>
      setPeriodValues((current) => ({
        ...current,
        [path]: current[path].map((existing, at) => (at === index ? value : existing)),
      })),
    periodChanged,
    /** Its value, or a period's, typed here differs from the report's. */
    edited: (provision: RunReportProvision) =>
      periodsOf(provision)
        ? periodChanged(provision)
        : // By content: a list ticked back to the report's is a new array.
          !sameParameterValue(rowValues[provision.path], provision.value),
    /** Its value, or a period's, is another value than the report's. */
    valueChanged: (provision: RunReportProvision) =>
      periodsOf(provision)
        ? periodChanged(provision)
        : !sameParameterValue(rowValues[provision.path], provision.value),
    adjusted,
  };
}

export type AdjustRowsState = ReturnType<typeof useAdjustRows>;

/** A report's value as Build's rows show it: its name, current law, its input and its ×. */
function adjustBlock({
  provision,
  rows,
  param,
  runYear,
  countryId,
}: {
  provision: RunReportProvision;
  rows: AdjustRowsState;
  param: ParameterMetadata | undefined;
  runYear: number;
  countryId: string;
}): ParameterValueBlock {
  const { path } = provision;
  const name = reportProvisionName(provision);
  // The parameter's place in the tree, on hover.
  const title = provision.breadcrumb || path;
  // The report's own lists (as it came in, if a recompute changed them): a
  // checklist gives back its period's, in their order and count, after a
  // name is unticked and ticked again, even once the panel closes and opens
  // again; and it offers every name they held.
  const reportOrigin = provision.listOrigin ?? nameListOrigin(provision);
  const names = nameListOriginNames(reportOrigin);
  const row = {
    path,
    param: param ?? ({ parameter: path, unit: provision.unit } as ParameterMetadata),
    // A report can name a parameter whose current law it doesn't know.
    editable: isEditableCurrentLaw(provision.baselineValue ?? null),
  };
  const block = { key: path, label: name, onRemove: () => rows.remove(path) };

  const periods = periodsOf(provision);
  if (periods) {
    return {
      ...block,
      heading: { name, title },
      rows: periods.map((period, index) => ({
        ...row,
        key: period.startDate,
        name: periodLabel(period, countryId),
        label: `${name}, ${periodLabel(period, countryId)}`,
        value: rows.periodValues[path]?.[index],
        baseline: periodBaseline(param?.values, period.startDate, provision.baselineValue),
        onChange: (next: unknown) => rows.setPeriodValue(path, index, next),
        list: {
          original: nameListOriginAt(reportOrigin, period.startDate) ?? period.value,
          names,
          dates: { from: period.startDate, to: period.endDate },
        },
      })),
    };
  }

  const value = rows.values[path];
  // Unedited, the run sends the report's change on its own dates; edited, it
  // runs from the report's year on (see useAdjustRows).
  const effective =
    sameParameterValue(value, provision.value) && provision.intervals?.length
      ? periodLabel(provision.intervals[0], countryId)
      : onwardLabel(`${runYear}-01-01`);
  return {
    ...block,
    rows: [
      {
        ...row,
        name,
        nameTitle: title,
        label: `New value for ${name}`,
        value,
        baseline: provision.baselineValue,
        effective,
        onChange: (next) => rows.setValue(path, next),
        list: {
          // The list in the report's year, which a later start doesn't change.
          original:
            nameListOriginAt(reportOrigin, yearReadDate(runYear, countryId)) ?? provision.value,
          names,
          dates: { from: `${runYear}-01-01`, to: FOREVER },
        },
      },
    ],
  };
}

/** What Build calls such a row, and the values before any change to it. */
const wordsFor = (noun: 'provision' | 'assumption') =>
  DRAFT_LIST_WORDS[noun === 'assumption' ? 'assumption' : 'parameter'];

/** What the panel's rows and their placeholders share: their headings, and its 44px boxes. */
const panelRows = (noun: 'provision' | 'assumption') =>
  ({
    firstHeading: wordsFor(noun).item,
    baselineHeading: wordsFor(noun).baseline,
    layout: 'page',
    tallBoxes: true,
  }) as const;

/** The rows' placeholders while their names and units load. */
export function AdjustRowsSkeleton({
  noun,
  rows,
}: {
  noun: 'provision' | 'assumption';
  rows: number;
}) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading parameter names">
      <ParameterValueRowsSkeleton {...panelRows(noun)} rows={Math.max(1, Math.min(rows, 5))} />
    </div>
  );
}

/**
 * The rows still in, what to say once all are removed, and the way to
 * bring removed ones back.
 */
export function AdjustRowList({
  rows,
  countryId,
  noun,
  allRemoved,
  runYear = Number(CURRENT_YEAR),
}: {
  rows: AdjustRowsState;
  countryId: string;
  /** What a row is, for "Restore 2 removed provisions". */
  noun: 'provision' | 'assumption';
  /** Said once every row is removed. */
  allRemoved: string;
  /** The year a recompute simulates, which a change here runs from: this year without it. */
  runYear?: number;
}) {
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const removedCount = rows.removed.size;
  return (
    <Stack style={{ gap: 0 }}>
      {rows.active.length > 0 ? (
        <ParameterValueRows
          {...panelRows(noun)}
          label={wordsFor(noun).items}
          blocks={rows.active.map((provision) =>
            adjustBlock({
              provision,
              rows,
              param: parameters?.[provision.path],
              runYear,
              countryId,
            })
          )}
        />
      ) : (
        <Text
          style={{
            fontSize: typography.fontSize.sm,
            color: colors.text.secondary,
            padding: `${spacing.md} ${spacing.lg}`,
          }}
        >
          {allRemoved}
        </Text>
      )}
      {removedCount > 0 && (
        <button
          type="button"
          onClick={rows.restoreAll}
          className="tw:max-sm:min-h-10"
          style={{
            border: 'none',
            borderTop: rows.active.length > 0 ? `1px solid ${colors.border.light}` : undefined,
            background: 'none',
            cursor: 'pointer',
            color: colors.text.secondary,
            fontSize: typography.fontSize.xs,
            fontFamily: typography.fontFamily.primary,
            padding: `${spacing.sm} ${spacing.lg}`,
            textAlign: 'left',
          }}
        >
          Restore {removedCount} removed {noun}
          {removedCount === 1 ? '' : 's'}
        </button>
      )}
    </Stack>
  );
}
