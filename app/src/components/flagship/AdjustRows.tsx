import { useState } from 'react';
import { IconX } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import { Stack, Text } from '@/components/ui';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { provisionIntervals, sameParameterValue, yearReadDate } from '@/libs/draftReform';
import { periodLabel, reportProvisionName } from '@/libs/flagship/draftLabels';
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
import { formatCurrentLaw, isNameList } from '@/utils/parameterValues';
import { DRAFT_LIST_WORDS } from './reform/draftListEditor';
import { Chip } from './reform/DraftTable';
import NumberInput from './reform/ValueInput';
import ValueInput from './ValueInput';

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

/**
 * One row: the name in full, a × that removes it, and its value to edit
 * with what it was quietly beside it, as Build shows it; or, set over
 * several periods, each period on its own line.
 */
function AdjustRow({
  provision,
  rows,
  countryId,
  noun,
  runYear,
}: {
  provision: RunReportProvision;
  rows: AdjustRowsState;
  countryId: string;
  noun: 'provision' | 'assumption';
  runYear?: number;
}) {
  const paramMetadata = useSelector(
    (state: RootState) => state.metadata.parameters?.[provision.path]
  );
  const inputParam =
    paramMetadata ?? ({ parameter: provision.path, unit: provision.unit } as ParameterMetadata);
  const name = reportProvisionName(provision);
  // What the value was before any change: the reform's baseline, or the model's default value.
  const baselineBeside =
    DRAFT_LIST_WORDS[noun === 'assumption' ? 'assumption' : 'parameter'].baselineBeside;
  const periods = periodsOf(provision);
  const value = rows.values[provision.path];
  // A list of names gets a checklist, as wide as its names.
  const listValue = isNameList(provision.baselineValue) || isNameList(provision.value);
  // The report's own lists (as it came in, if a recompute changed them): a
  // checklist gives back its period's, in their order and count, after a
  // name is unticked and ticked again, even once the panel closes and opens
  // again; and it offers every name they held.
  const reportOrigin = provision.listOrigin ?? nameListOrigin(provision);
  const reportNames = nameListOriginNames(reportOrigin);
  const originalOn = (date: string | undefined, value: unknown) =>
    (date && nameListOriginAt(reportOrigin, date)) ?? value;
  // Current law as the row says it beside the value. A list's checklist
  // shows current law itself, so a list row has no such caption.
  const baselineText = formatCurrentLaw(provision.baselineValue, provision.unit, countryId);
  return (
    <Stack
      style={{
        gap: spacing.sm,
        padding: `${spacing.md} ${spacing.lg}`,
        borderBottom: `1px solid ${colors.border.light}`,
      }}
    >
      <Stack
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        {/* The name in full, wrapping; the parameter's place in the tree on hover. */}
        <Text
          title={provision.breadcrumb || provision.path}
          style={{
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.medium,
            lineHeight: typography.lineHeight.tight,
            color: colors.text.primary,
          }}
        >
          {name}
        </Text>
        <button
          type="button"
          onClick={() => rows.remove(provision.path)}
          aria-label={`Remove ${name}`}
          // A fingertip wide on a phone, without moving the name.
          className="tw:max-sm:-my-3 tw:max-sm:-mr-3 tw:max-sm:inline-flex tw:max-sm:size-10 tw:max-sm:items-center tw:max-sm:justify-center"
          style={{
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            color: colors.text.secondary,
            padding: 2,
            flexShrink: 0,
          }}
        >
          <IconX size={14} />
        </button>
      </Stack>
      {periods ? (
        // Each period on its own line: its dates, then its value to edit.
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
          {periods.map((period, index) => {
            const label = `${name}, ${periodLabel(period, countryId)}`;
            const onChange = (next: unknown) => rows.setPeriodValue(provision.path, index, next);
            const lawThen = periodBaseline(
              paramMetadata?.values,
              period.startDate,
              provision.baselineValue
            );
            return (
              <div
                key={period.startDate}
                style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}
              >
                <span
                  style={{
                    width: 84,
                    flexShrink: 0,
                    fontSize: typography.fontSize.xs,
                    color: colors.text.secondary,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {periodLabel(period, countryId)}
                </span>
                {typeof period.value === 'boolean' ? (
                  <ValueInput
                    value={rows.periodValues[provision.path]?.[index]}
                    onChange={onChange}
                    ariaLabel={label}
                  />
                ) : (
                  <div
                    // 44px high, as every box in the panel.
                    className="tw:[&_[data-slot=input]]:h-11 tw:[&_[data-slot=date-picker]]:h-11"
                    style={{ width: listValue ? undefined : 150 }}
                  >
                    <NumberInput
                      param={inputParam}
                      value={rows.periodValues[provision.path]?.[index]}
                      onChange={onChange}
                      ariaLabel={label}
                      baseline={lawThen}
                      original={originalOn(period.startDate, period.value)}
                      listNames={reportNames}
                      dates={{ from: period.startDate, to: period.endDate }}
                    />
                  </div>
                )}
              </div>
            );
          })}
          {!listValue && (
            <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
              {baselineBeside}: {baselineText}
            </Text>
          )}
        </div>
      ) : (
        /* The value to edit; what it was, quietly beside it, as Build shows it. */
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing.sm,
          }}
        >
          {typeof value === 'boolean' ? (
            <ValueInput
              value={value}
              onChange={(next) => rows.setValue(provision.path, next)}
              ariaLabel={`New value for ${name}`}
            />
          ) : (
            // Build's box: rates as percentages, amounts with their currency;
            // a list of names, Build's checklist.
            <div
              // 44px high, as every box in the panel.
              className="tw:[&_[data-slot=input]]:h-11 tw:[&_[data-slot=date-picker]]:h-11"
              style={{ width: listValue ? undefined : 150 }}
            >
              <NumberInput
                param={inputParam}
                value={value}
                onChange={(next) => rows.setValue(provision.path, next)}
                ariaLabel={`New value for ${name}`}
                baseline={provision.baselineValue}
                // The list in the report's year, which a later start doesn't change.
                original={originalOn(
                  yearReadDate(runYear ?? CURRENT_YEAR, countryId),
                  provision.value
                )}
                listNames={reportNames}
                // A change here runs from the report's year on (see useAdjustRows).
                dates={{ from: `${runYear ?? CURRENT_YEAR}-01-01`, to: FOREVER }}
              />
            </div>
          )}
          {!listValue && !sameParameterValue(value, provision.baselineValue) && (
            <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
              {baselineBeside}: {baselineText}
            </Text>
          )}
        </div>
      )}
    </Stack>
  );
}

/**
 * Build's columns in the Adjust panel: the name, current law (or a model
 * assumption's default value), the new value,
 * when it takes effect, and ×. Below 640px a row has two parts, the name and
 * × on top and the other three under them, and the headings drop the name's.
 */
const COLUMNS_GRID =
  'tw:grid tw:items-center tw:gap-2 tw:grid-cols-[minmax(0,1fr)_76px_128px_76px_24px] tw:max-[640px]:grid-cols-[minmax(0,1fr)_128px_76px_24px]';
const ROW_AREAS =
  "tw:[grid-template-areas:'name_law_value_when_remove'] tw:max-[640px]:[grid-template-areas:'name_name_name_remove'_'law_value_when_when']";
const HEADING_AREAS =
  "tw:[grid-template-areas:'name_law_value_when_remove'] tw:max-[640px]:[grid-template-areas:'law_value_when_when']";

const headingCell: React.CSSProperties = {
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
};

/** Build's column headings over the rows, with no background or border of their own. */
function ColumnHeadings({ noun }: { noun: 'provision' | 'assumption' }) {
  const words = DRAFT_LIST_WORDS[noun === 'assumption' ? 'assumption' : 'parameter'];
  return (
    <div
      className={`${COLUMNS_GRID} ${HEADING_AREAS}`}
      style={{ padding: `${spacing.md} ${spacing.lg} ${spacing.xs}` }}
    >
      <span className="tw:[grid-area:name] tw:max-[640px]:hidden" style={headingCell}>
        {words.item}
      </span>
      <span className="tw:[grid-area:law]" style={headingCell}>
        {words.baseline}
      </span>
      <span className="tw:[grid-area:value]" style={headingCell}>
        New value
      </span>
      <span className="tw:[grid-area:when]" style={headingCell}>
        Effective
      </span>
    </div>
  );
}

/**
 * A single value in Build's columns: its name in the text's own weight,
 * current law (or a model assumption's default value), its box, the year it
 * takes effect from, and ×.
 */
function AdjustColumnsRow({
  provision,
  rows,
  countryId,
  runYear,
}: {
  provision: RunReportProvision;
  rows: AdjustRowsState;
  countryId: string;
  runYear?: number;
}) {
  const paramMetadata = useSelector(
    (state: RootState) => state.metadata.parameters?.[provision.path]
  );
  const inputParam =
    paramMetadata ?? ({ parameter: provision.path, unit: provision.unit } as ParameterMetadata);
  const name = reportProvisionName(provision);
  // A change here runs from the report's year on (see useAdjustRows).
  const fromYear = runYear ?? CURRENT_YEAR;
  // Unedited, the run sends the report's change on its own dates, as
  // Build's Effective column gives them.
  const value = rows.values[provision.path];
  const effective =
    sameParameterValue(value, provision.value) && provision.intervals?.length
      ? periodLabel(provision.intervals[0], countryId)
      : `from ${fromYear}`;
  return (
    <div
      data-adjust-row
      className={`${COLUMNS_GRID} ${ROW_AREAS}`}
      style={{
        padding: `${spacing.md} ${spacing.lg}`,
        borderBottom: `1px solid ${colors.border.light}`,
      }}
    >
      {/* The name in full, wrapping; the parameter's place in the tree on hover. */}
      <Text
        title={provision.breadcrumb || provision.path}
        className="tw:[grid-area:name]"
        style={{
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.normal,
          lineHeight: typography.lineHeight.tight,
          color: colors.text.primary,
        }}
      >
        {name}
      </Text>
      <span
        className="tw:[grid-area:law]"
        style={{
          fontSize: typography.fontSize.sm,
          color: colors.text.secondary,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {formatCurrentLaw(provision.baselineValue, provision.unit, countryId)}
      </span>
      {/* Build's box, 44px high as every box in the panel. */}
      <div className="tw:min-w-0 tw:[grid-area:value] tw:[&_[data-slot=input]]:h-11 tw:[&_[data-slot=date-picker]]:h-11">
        <NumberInput
          param={inputParam}
          value={value}
          onChange={(next) => rows.setValue(provision.path, next)}
          ariaLabel={`New value for ${name}`}
          baseline={provision.baselineValue}
          original={provision.value}
          dates={{ from: `${fromYear}-01-01`, to: FOREVER }}
        />
      </div>
      <span className="tw:min-w-0 tw:[grid-area:when]">
        <Chip>{effective}</Chip>
      </span>
      <button
        type="button"
        onClick={() => rows.remove(provision.path)}
        aria-label={`Remove ${name}`}
        // A fingertip wide on a phone, without moving the row.
        className="tw:inline-flex tw:items-center tw:justify-center tw:justify-self-end tw:[grid-area:remove] tw:max-sm:-my-2 tw:max-sm:-mr-2 tw:max-sm:size-10"
        style={{
          border: 'none',
          background: 'none',
          cursor: 'pointer',
          color: colors.text.secondary,
          padding: 2,
        }}
      >
        <IconX size={14} />
      </button>
    </div>
  );
}

/**
 * Whether AdjustRowList ends in a row, which draws its own bottom border.
 * The restore button and the "All … removed" text draw none.
 */
export function adjustListEndsInRow(rows: AdjustRowsState) {
  return rows.active.length > 0 && rows.removed.size === 0;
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
  runYear,
  columns = false,
}: {
  rows: AdjustRowsState;
  countryId: string;
  /** What a row is, for "Restore 2 removed provisions". */
  noun: 'provision' | 'assumption';
  /** Said once every row is removed. */
  allRemoved: string;
  /** The year a recompute simulates, which a list's change runs from: this year without it. */
  runYear?: number;
  /**
   * Build's columns: headings, then a single value one row each. A value
   * over several periods, a list or a switch keeps its own row.
   */
  columns?: boolean;
}) {
  const removedCount = rows.removed.size;
  const inColumns = (provision: RunReportProvision) =>
    columns &&
    !periodsOf(provision) &&
    typeof rows.values[provision.path] !== 'boolean' &&
    !isNameList(provision.baselineValue) &&
    !isNameList(provision.value);
  return (
    <Stack style={{ gap: 0 }}>
      {rows.active.some(inColumns) && <ColumnHeadings noun={noun} />}
      {rows.active.map((provision) =>
        inColumns(provision) ? (
          <AdjustColumnsRow
            key={provision.path}
            provision={provision}
            rows={rows}
            countryId={countryId}
            runYear={runYear}
          />
        ) : (
          <AdjustRow
            key={provision.path}
            provision={provision}
            rows={rows}
            countryId={countryId}
            noun={noun}
            runYear={runYear}
          />
        )
      )}
      {rows.active.length === 0 && (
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
