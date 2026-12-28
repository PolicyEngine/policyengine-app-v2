import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { IconAdjustmentsHorizontal } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import { intervalValueAt, type BillChange } from '@/api/billFeed';
import { ListBlocks, ListText } from '@/components/flagship/ListChangeText';
import ProvisionSkeleton from '@/components/flagship/ProvisionSkeleton';
import ReportCard from '@/components/flagship/report/ReportCard';
import {
  NARROW_ONLY,
  ReportTableScroll,
  useReportTableStyles,
  WIDE_ONLY,
} from '@/components/flagship/report/ReportTable';
import { ErrorState } from '@/components/flagship/states';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { provisionIntervals, yearReadDate } from '@/libs/draftReform';
import { changeNamesPath } from '@/libs/flagship/billProvisions';
import { changeDateLabel, dayLabel, reportProvisionName } from '@/libs/flagship/draftLabels';
import { listWords, NO_CHANGE } from '@/libs/flagship/nameLabels';
import { sameNames } from '@/libs/flagship/nameList';
import { currentLawIn } from '@/libs/flagship/reportProvenance';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import type { RootState } from '@/store';
import type { Policy } from '@/types/ingredients/Policy';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';
import {
  ValueIntervalCollection,
  type ValueInterval,
  type ValuesList,
} from '@/types/subIngredients/valueInterval';
import { parameterBreadcrumb } from '@/utils/parameterLabels';
import { displayValue, formatCurrentLaw } from '@/utils/parameterValues';

/** One policy's values: a column of the table, under its heading. */
export interface PolicyValuesColumn {
  /** The column's heading, such as "Reform", "Baseline" or "Your reform". */
  heading: string;
  /** The parameters the policy sets, each with its dated values. */
  parameters: Parameter[];
  /**
   * What the other policies are compared with, such as a report's custom
   * baseline: its values show plain, as current law's do. The other
   * columns' values are teal and bold.
   */
  comparedWith?: boolean;
}

/** Whether the parameters' names, units and current law have loaded. */
export type PolicyValuesStatus = 'ready' | 'loading' | 'error';

/** When a value applies: its first and last day. */
type Span = Pick<ValueInterval, 'startDate' | 'endDate'>;

/**
 * Report provisions as a column: each provision's dated values, or its one
 * value from this year on (`provisionIntervals`).
 */
export function provisionsColumn(
  provisions: ReadonlyArray<Pick<RunReportProvision, 'path' | 'value' | 'intervals'>>,
  heading: string
): PolicyValuesColumn {
  return {
    heading,
    parameters: provisions.map((provision) => ({
      name: provision.path,
      values: provisionIntervals(provision),
    })),
  };
}

/**
 * A report's policies as columns: the baseline's, under its name or
 * "Baseline", unless the baseline is current law, then "After" when the
 * report runs a reform, each with the parameters its policy sets. Current
 * law, or a policy not among `policies`, sets none.
 */
export function reportPolicyColumns({
  baselinePolicyId,
  reformPolicyId,
  currentLawPolicyId,
  policies,
  baselineName,
}: {
  baselinePolicyId: string;
  /** The reform's policy; null when the report runs none. */
  reformPolicyId: string | null;
  /** The ID current law goes by. */
  currentLawPolicyId: string;
  policies: Array<Pick<Policy, 'id' | 'parameters'>>;
  /** What the report calls its baseline, when it isn't current law. */
  baselineName?: string | null;
}): PolicyValuesColumn[] {
  const parametersOf = (policyId: string): Parameter[] =>
    policyId === currentLawPolicyId
      ? []
      : (policies.find((policy) => policy.id === policyId)?.parameters ?? []);
  return [
    ...(baselinePolicyId === currentLawPolicyId
      ? []
      : [
          {
            heading: baselineName || 'Baseline',
            parameters: parametersOf(baselinePolicyId),
            comparedWith: true,
          },
        ]),
    ...(reformPolicyId === null
      ? []
      : [{ heading: 'After', parameters: parametersOf(reformPolicyId) }]),
  ];
}

interface PolicyValuesTableProps {
  /**
   * The policies, one column each, after current law. Columns that hold the
   * same values share one column, under their headings joined with " / ",
   * except in a column grid (`PolicyValuesGrid`), where each keeps its own.
   */
  columns: PolicyValuesColumn[];
  /**
   * Where names, units, descriptions and current law are read; the loaded
   * metadata (`state.metadata.parameters`) when unset. An empty collection
   * shows each parameter by its path, without current law or units.
   */
  parameters?: ParameterMetadataCollection;
  /** The first value column's heading. */
  currentLawHeading?: string;
  /**
   * Shows each column's value in this year, read on `yearReadDate`, with no
   * dates. Without it, each period between the dates the columns' values
   * start and end is a row with its dates, against current law in its
   * start date's year. A list of names also starts a row where current
   * law's list changes, and reads it on the row's first day.
   */
  year?: string | number;
  /**
   * The provisions a report or a bill recorded. Each names a parameter the
   * metadata lacks by its breadcrumb, and gives current law where the
   * metadata lacks the parameter, or, with `priorLawBaseline`, the law
   * before the bill.
   */
  recorded?: RunReportProvision[];
  /**
   * The values compare with the law before them, which today's law already
   * includes: an enacted bill. Current law is the law before the bill that
   * `recorded` keeps by date (`baselineIntervals`); where it keeps none, no
   * law before the bill is known.
   */
  priorLawBaseline?: boolean;
  /** A tracked bill's changes as the tracker wrote them, shown in place of the parameters' rows. */
  billChanges?: BillChange[];
  /** 'loading' holds the rows' places; 'error' says so, with `onRetry`. */
  status?: PolicyValuesStatus;
  onRetry?: () => unknown;
  /** Shown when no column sets a parameter; without it, nothing is drawn then. */
  emptyText?: string;
  /** Draws the table in a card under this heading, as the economy report shows it. */
  title?: string;
  /** The table's name for assistive technology when it has no `title`; "Parameters" without either. */
  label?: string;
  /**
   * The country whose dates the values follow: a policy saved in another
   * country than the page's. The page's country when unset.
   */
  countryId?: string;
}

/** The date columns need more room: they show from the medium breakpoint up. */
const DATES_WIDE = 'tw:hidden tw:md:table-cell tw:@max-[62rem]/article:hidden';
/** The dates folded under the name, below the medium breakpoint. */
const DATES_NARROW = 'tw:block tw:md:hidden tw:@max-[62rem]/article:block';

const headerCell: React.CSSProperties = {
  padding: `0 ${spacing.md} ${spacing.sm}`,
  textAlign: 'right',
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
  whiteSpace: 'nowrap',
};

/**
 * A policy's name longer than this many characters wraps; a shorter one,
 * such as "Your reform" or "Baseline / Reform", stays on one line even
 * when the name column's descriptions press on it.
 */
const LONG_POLICY_HEADING = 24;

/**
 * A long policy name, such as a saved reform's: it wraps within its
 * values' width, breaking a word without spaces where it must, so the
 * table keeps to its card.
 */
const longPolicyHeading: React.CSSProperties = {
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  maxWidth: 220,
};

const bodyCell: React.CSSProperties = {
  paddingTop: spacing.md,
  paddingRight: spacing.md,
  paddingBottom: spacing.md,
  paddingLeft: spacing.md,
  verticalAlign: 'top',
};

/** The gap between a parameter's name and its description, and so between its dated rows. */
const DATED_ROW_GAP = '2px';

/**
 * Every row of a parameter but its last. Where the parameter's name and
 * description are taller than its rows, Chrome spreads the extra height
 * over the rows in proportion to their heights, moving the dated values
 * apart; a 1 px height (a minimum, for a table row) gives it all to the
 * last row instead, below the last value. Measured in Chrome only.
 */
const fitRow: React.CSSProperties = { height: '1px' };

/**
 * A value or date cell's padding in a parameter's row `rowIndex` of
 * `rowCount`: the cells' padding above the first row and below the last
 * only, so a parameter's dated values sit as close as its name and its
 * description do (with fitRow on every row but the last). A `list` shows
 * an option a row, so its rows keep the cells' padding above: without it,
 * a period's options would run on from those of the one before.
 */
function rowPadding(rowIndex: number, rowCount: number, list?: boolean): React.CSSProperties {
  return {
    paddingTop: rowIndex === 0 || list ? spacing.md : DATED_ROW_GAP,
    paddingBottom: rowIndex === rowCount - 1 ? spacing.md : 0,
  };
}

/** Values: right-aligned like the numbers they mostly are, wrapping when long. */
const valueCell: React.CSSProperties = {
  textAlign: 'right',
  minWidth: 88,
  maxWidth: 220,
  fontVariantNumeric: 'tabular-nums',
};

/**
 * A list's cell: its options read from the left, a row each, in a wider
 * column than a number needs, so fewer of them wrap.
 */
const listCell: React.CSSProperties = { textAlign: 'left', minWidth: 130, maxWidth: 260 };

const dateCell: React.CSSProperties = {
  textAlign: 'right',
  whiteSpace: 'nowrap',
  color: colors.text.secondary,
  fontVariantNumeric: 'tabular-nums',
};

const foldLine: React.CSSProperties = {
  marginTop: spacing.xs,
  color: colors.text.secondary,
};

/** A column's heading above its list, in the narrow fold. */
const foldHeading: React.CSSProperties = {
  display: 'block',
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
};

/** A policy's value as the old changes card showed it: teal and bold. */
const newValue: React.CSSProperties = {
  color: colors.primary[700],
  fontWeight: typography.fontWeight.semibold,
};

/** Current law's look, and that of what the policies are compared with: plain. */
const plainValue: React.CSSProperties = { color: colors.text.secondary };

/**
 * Every row: no background of its own, so the table shows the page or
 * card it sits on (the pages' style sheet makes rows white).
 */
const transparentRow: React.CSSProperties = { backgroundColor: 'transparent' };

const foldDates: React.CSSProperties = {
  marginTop: 2,
  fontSize: typography.fontSize.xs,
  color: colors.text.secondary,
};

/** The pages' metadata, read once: the table's default `parameters`. */
const selectParameters = (state: RootState) => state.metadata.parameters;

/** Current law as text: a formula's amount says so, and a switch reads True or False. */
function currentLawText(value: unknown, unit: string | null, countryId?: string): string {
  return typeof value === 'boolean'
    ? displayValue(value, unit)
    : formatCurrentLaw(value, unit, countryId);
}

/** A list's names as their codes: another country's, which this page's variables don't name. */
const CODES = listWords(null, null);

/** A list's entries as names; undefined for any other value. */
function listEntries(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.map(String) : undefined;
}

/** Whether two of a parameter's values hold the same names; one that is no list holds none. */
function sameList(first: unknown, second: unknown): boolean {
  return sameNames(listEntries(first) ?? [], listEntries(second) ?? []);
}

/**
 * The dates a list of names changes on in current law: where two dated
 * lists in turn hold the same names, only the first.
 */
function listChangeDates(values: ValuesList): string[] {
  return Object.entries(values)
    .sort(([first], [second]) => (first < second ? -1 : first > second ? 1 : 0))
    .filter(([, list], index, dated) => index === 0 || !sameList(list, dated[index - 1][1]))
    .map(([date]) => date);
}

/** A column's value in a row: as the policy sets it, or current law where it sets nothing. */
interface CellValue {
  value: unknown;
  /** The policy sets no value here: the cell holds current law. */
  currentLaw: boolean;
}

/** One line of a parameter: a dated value, or, with a year, its value that year. */
interface PeriodRow {
  /** Its dates, in dated rows; absent for a year's values or an undated parameter. */
  period?: Span;
  /** Current law for it; undefined where it is not known. */
  currentLaw: unknown;
  /** Each column's value. */
  values: CellValue[];
}

/** A parameter's rows, under its name. */
interface ParameterGroup {
  key: string;
  name: string;
  /** Under the name: the parameter's description, or its place in the model. */
  detail?: string;
  /** Where in a bill, e.g. "Section 1, amending C.G.S. § 12-700". */
  section?: string;
  /** The full breadcrumb, for the name's tooltip. */
  breadcrumb?: string;
  /** A path with no label wraps anywhere rather than running into the next column. */
  unlabelled?: boolean;
  unit: string | null;
  /** Its values list names: each cell says what the policy takes out of current law and puts in. */
  list?: boolean;
  /** No law before the bill is known (an enacted bill's own value): current law reads "—". */
  priorLawUnknown?: boolean;
  rows: PeriodRow[];
  /** A tracker row's written values, in place of `rows`' values. */
  written?: { before: string; after: string; dates?: Span };
}

/** A column as the table shows it: its values by parameter, after equal columns are joined. */
interface ShownColumn {
  heading: string;
  values: Map<string, ValueInterval[]>;
  /** Only what the other policies are compared with: its values show plain. */
  comparedWith: boolean;
}

/**
 * A stored date written in full, so that dates compare as text: API v1's
 * household calculation reads "2026" as 2026-01-01, and economy reports
 * read "2026-1-1" as that day. Any other text stays as it is.
 */
function fullDate(date: string): string {
  const [, year, month = '1', day = '1'] =
    /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?(?:T.*)?$/.exec(date) ?? [];
  return year ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : date;
}

/** Dated values as stored, each with its dates written in full. */
const withFullDates = (intervals: ValueInterval[]): ValueInterval[] =>
  intervals.map((interval) => ({
    ...interval,
    startDate: fullDate(interval.startDate),
    endDate: fullDate(interval.endDate),
  }));

const byStartDate = (a: ValueInterval, b: ValueInterval) =>
  a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0;

/**
 * A parameter's values as the model reads them, in date order: each value
 * replaces those before it in the list over its own dates, so values that
 * overlap (a phase-in whose values each run to no end) end where the next
 * starts. ValueIntervalCollection.addInterval does the same, but also
 * joins equal neighbours and throws on dates it can't read, which a
 * read-only table must not.
 */
function effectiveIntervals(intervals: ValueInterval[]): ValueInterval[] {
  let effective: ValueInterval[] = [];
  for (const interval of intervals) {
    effective = [
      ...effective.flatMap((earlier) => {
        if (earlier.endDate < interval.startDate || earlier.startDate > interval.endDate) {
          return [earlier];
        }
        const before =
          earlier.startDate < interval.startDate
            ? [{ ...earlier, endDate: shiftedDate(interval.startDate, -1) }]
            : [];
        const after =
          earlier.endDate > interval.endDate
            ? [{ ...earlier, startDate: shiftedDate(interval.endDate, 1) }]
            : [];
        return [...before, ...after];
      }),
      interval,
    ];
  }
  return effective.sort(byStartDate);
}

/** A column's values by parameter, in a form two columns with the same values share. */
function columnKey(values: Map<string, ValueInterval[]>): string {
  return JSON.stringify(
    [...values.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, intervals]) => [
        name,
        intervals.map((interval) => [interval.startDate, interval.endDate, interval.value]),
      ])
  );
}

/**
 * The columns to show: those holding the same values share one, under each
 * heading, unless `join` is false, when each keeps its own.
 */
function joinEqualColumns(columns: PolicyValuesColumn[], join = true): ShownColumn[] {
  const shown: Array<{
    headings: string[];
    key: string;
    values: Map<string, ValueInterval[]>;
    comparedWith: boolean;
  }> = [];
  for (const column of columns) {
    const values = new Map(
      column.parameters.map((parameter) => [
        parameter.name,
        effectiveIntervals(withFullDates(parameter.values)),
      ])
    );
    const key = columnKey(values);
    const same = join ? shown.find((candidate) => candidate.key === key) : undefined;
    if (same) {
      same.headings.push(column.heading);
      // A column a policy shares with what it is compared with is that policy's.
      same.comparedWith = same.comparedWith && !!column.comparedWith;
    } else {
      shown.push({ headings: [column.heading], key, values, comparedWith: !!column.comparedWith });
    }
  }
  return shown.map(({ headings, values, comparedWith }) => ({
    heading: headings.join(' / '),
    values,
    comparedWith,
  }));
}

/** Every parameter a column sets, once each, in the order the columns give them. */
function parameterNames(columns: ShownColumn[]): string[] {
  return [...new Set(columns.flatMap((column) => [...column.values.keys()]))];
}

/** `text` with its first letter lower case: "Current law" reads "current law" in brackets. */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** The ISO date `days` days from `date`; `date` itself when it isn't one. */
function shiftedDate(date: string, days: number): string {
  const day = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) {
    return date;
  }
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/**
 * The periods several columns' dated values make together, in date
 * order: a new one wherever any column's value starts or ends, and on
 * each of `lawDates`, so rows never overlap. A period in which no column
 * sets a value is left out. With one column and no `lawDates`, they are
 * its own dated values, as the model reads them.
 */
function datedPeriods(intervalsByColumn: ValueInterval[][], lawDates: string[]): Span[] {
  const intervals = intervalsByColumn.flat();
  if (intervals.length === 0) {
    return [];
  }
  const lastEnd = intervals.reduce(
    (max, interval) => (interval.endDate > max ? interval.endDate : max),
    intervals[0].endDate
  );
  const starts = [
    ...new Set([
      ...intervals.flatMap((interval) => [interval.startDate, shiftedDate(interval.endDate, 1)]),
      ...lawDates,
    ]),
  ]
    .filter((startDate) => startDate <= lastEnd)
    .sort();
  return starts.flatMap((startDate, index) => {
    const set = intervals.some(
      (interval) => interval.startDate <= startDate && startDate <= interval.endDate
    );
    if (!set) {
      return [];
    }
    const endDate = index + 1 < starts.length ? shiftedDate(starts[index + 1], -1) : lastEnd;
    return [{ startDate, endDate }];
  });
}

/** The dates several spans cover together, from the first start to the last end. */
function combinedSpan(spans: Span[]): Span | null {
  if (spans.length === 0) {
    return null;
  }
  return {
    startDate: spans.reduce(
      (min, span) => (span.startDate < min ? span.startDate : min),
      spans[0].startDate
    ),
    endDate: spans.reduce(
      (max, span) => (span.endDate > max ? span.endDate : max),
      spans[0].endDate
    ),
  };
}

/** The tables of one column grid: how many there are, and how many value columns the widest shows. */
interface ColumnGrid {
  /** How many tables take part in the grid: with one alone, it has nothing to line up with. */
  tables: number;
  /** The most value columns a table in the grid shows, the first (current law's) included. */
  valueColumns: number;
  /** Records how many value columns a table shows; the function it returns takes that away. */
  register: (tableId: string, valueColumns: number) => () => void;
}

const ColumnGridContext = createContext<ColumnGrid | null>(null);

/** A value column's width in a column grid, which holds a heading such as "Default value" and a value. */
const GRID_VALUE_COLUMN_WIDTH = '9rem';

/** A column of a column grid: wide screens only, as its cells are. */
const GRID_COLUMN = 'tw:hidden tw:sm:table-column tw:@max-[48rem]/article:hidden';

/** A date column's width in a column grid, which holds "Jan 1, 2026" or "No end date". */
const GRID_DATE_COLUMN_WIDTH = '7rem';

/** A date column of a column grid: from the width at which the dates show (`DATES_WIDE`). */
const GRID_DATE_COLUMN = 'tw:hidden tw:md:table-column tw:@max-[62rem]/article:hidden';

/**
 * Lays the tables inside it on one column grid, so that each value column
 * sits under the one above: every value column has one width, and a table
 * with fewer value columns than the widest leaves blank columns after its
 * first. The first value column (current law, or a dynamic's default) and
 * the last (the reform) are then aligned in every table, and so are the
 * dates ("Start" and "End") of tables with dates, which each have one width
 * too. The tables are either all with a year or all with dates. A table
 * takes part while it loads and once it has rows: one alone, such as a
 * report's "Policy changes" with no "Model assumptions" after it, or beside
 * a table that loaded with nothing to show or failed, is laid out as
 * outside a grid. Columns with the same values keep their own headings and
 * columns, not one joined heading ("Baseline / After"). The policies'
 * headings may wrap, so a baseline's name keeps within its column.
 */
export function PolicyValuesGrid({ children }: { children: ReactNode }) {
  const [countsByTable, setCountsByTable] = useState<Record<string, number>>({});
  const register = useCallback((tableId: string, valueColumns: number) => {
    setCountsByTable((counts) =>
      counts[tableId] === valueColumns ? counts : { ...counts, [tableId]: valueColumns }
    );
    return () =>
      setCountsByTable((counts) => {
        const remaining = { ...counts };
        delete remaining[tableId];
        return remaining;
      });
  }, []);
  const tables = Object.keys(countsByTable).length;
  const valueColumns = Math.max(0, ...Object.values(countsByTable));
  const grid = useMemo(
    () => ({ tables, valueColumns, register }),
    [tables, valueColumns, register]
  );
  return <ColumnGridContext.Provider value={grid}>{children}</ColumnGridContext.Provider>;
}

/**
 * A policy's values beside current law, read only, in the economy report's
 * form: each change's name with the parameter's description under it,
 * current law, a column for each policy, then when each value starts and
 * ends. A parameter has a row for each period between the dates its
 * values start and end in any column, read against current law in the
 * period's start year; with `year`, each column
 * shows its value in that year instead, with no dates. A column shows
 * current law where its policy sets nothing. On a narrow screen the values
 * and dates fold under the name.
 *
 * A list of names shows an option a row, by label: current law's list,
 * then what each policy takes out of it and puts in. On a narrow screen
 * each sits under its column's heading. A list kept past a date
 * on which current law's changes starts a new row there, and each row
 * reads current law on its first day.
 *
 * The Reforms page, the admin pages, the paused Ask page, and economy and
 * household reports all draw it.
 */
export default function PolicyValuesTable({
  columns,
  parameters,
  currentLawHeading = 'Current law',
  year,
  recorded,
  priorLawBaseline = false,
  billChanges,
  status = 'ready',
  onRetry,
  emptyText,
  title,
  label,
  countryId: policyCountryId,
}: PolicyValuesTableProps) {
  const pageCountryId = useCurrentCountry();
  const countryId = policyCountryId ?? pageCountryId;
  const storeParameters = useSelector(selectParameters);
  const metadata: ParameterMetadataCollection = parameters ?? storeParameters ?? {};
  const tableStyles = useReportTableStyles();
  // Dates as the country writes them: "Jan 1, 2026" in the US; in the UK,
  // the tax year ("2026-27") for a change from a year's start, else "1 Apr 2026".
  const dateText = (date: string) => changeDateLabel(date, countryId);
  // A UK period that ends before 6 April ends before the tax year a change
  // from 1 January reads as: it starts on "1 Jan 2026", not in "2026-27".
  const startText = ({ startDate, endDate }: Span) =>
    countryId === 'uk' && endDate < `${startDate.slice(0, 4)}-04-06`
      ? dayLabel(startDate, countryId)
      : dateText(startDate);
  const endText = (date: string) => (date === FOREVER ? 'No end date' : dateText(date));
  const spanText = (span: Span) =>
    span.endDate === FOREVER
      ? `From ${startText(span)}`
      : `${startText(span)} – ${dateText(span.endDate)}`;

  // The variables that name a list's entries are this country's: another's lists keep their codes.
  const inPageCountry = countryId === pageCountryId;

  const dated = year === undefined;
  // In a column grid (`PolicyValuesGrid`), a table gives its value columns,
  // and its date columns when it has dates, the grid's widths, and leaves
  // blank columns after its first value column when another table in the
  // grid shows more. It records its count before
  // the browser draws, so no table is drawn once without its blank columns.
  // Its columns keep their own headings, so a heading sits in the same place
  // in every table of the grid.
  const grid = useContext(ColumnGridContext);
  const inGrid = grid !== null && grid.tables > 1;
  const shownColumns = joinEqualColumns(columns, !inGrid);
  const recordedByPath = new Map(
    (recorded ?? []).map((provision) => [
      provision.path,
      {
        ...provision,
        baselineIntervals:
          provision.baselineIntervals && withFullDates(provision.baselineIntervals),
      },
    ])
  );

  const gridTableId = useId();
  const ownValueColumns = 1 + shownColumns.length;
  const registerInGrid = grid?.register;
  const blankColumnCount = inGrid ? Math.max(0, grid.valueColumns - ownValueColumns) : 0;
  const blankCells = (rowKey: string) =>
    Array.from({ length: blankColumnCount }, (_unused, index) => (
      <td key={`${rowKey}-blank-${index}`} aria-hidden className={WIDE_ONLY} />
    ));

  /** The law a recorded provision reads against on `date`: by date where the tracker kept it. */
  const recordedLawOn = (provision: RunReportProvision, date: string): unknown => {
    const byDate = provision.baselineIntervals
      ? intervalValueAt(provision.baselineIntervals, date)
      : undefined;
    return byDate === undefined ? provision.baselineValue : byDate;
  };

  /**
   * Current law for a parameter in `lawYear`: the law before the bill, the
   * metadata's, or recorded. The tracker's law, kept by the bill's own
   * dates, is read on `recordedDate`, a dated row's start.
   */
  const currentLawFor = (
    path: string,
    lawYear: string | number,
    recordedDate: string = yearReadDate(lawYear, countryId)
  ): unknown => {
    const recordedProvision = recordedByPath.get(path);
    if (priorLawBaseline && recordedProvision) {
      return recordedLawOn(recordedProvision, recordedDate);
    }
    const values = metadata[path]?.values;
    if (values) {
      return currentLawIn(values, String(lawYear), countryId);
    }
    return recordedProvision ? recordedLawOn(recordedProvision, recordedDate) : undefined;
  };

  /** Current law's dated lists, where the metadata gives the law a list's rows read against. */
  const datedLawLists = (path: string): ValuesList | undefined =>
    priorLawBaseline && recordedByPath.has(path) ? undefined : metadata[path]?.values;

  /** The dates the recorded law changes its list on, where that is the law a list's rows read against. */
  const recordedListChangeDates = (path: string): string[] => {
    const provision = recordedByPath.get(path);
    return (provision?.baselineIntervals ?? [])
      .flatMap((interval) => [interval.startDate, shiftedDate(interval.endDate, 1)])
      .filter(
        (date) =>
          !sameList(
            recordedLawOn(provision!, date),
            recordedLawOn(provision!, shiftedDate(date, -1))
          )
      );
  };

  /** A column's value on `date`, or current law where it sets nothing then. */
  const cellOn = (
    column: ShownColumn,
    path: string,
    date: string,
    currentLaw: unknown
  ): CellValue => {
    const intervals = column.values.get(path);
    // By the dates' text: ValueIntervalCollection.getValueAtDate throws on a date it can't read.
    const value = intervals ? intervalValueAt(intervals, date) : undefined;
    return value === undefined
      ? { value: currentLaw, currentLaw: true }
      : { value, currentLaw: false };
  };

  const rowsFor = (path: string): PeriodRow[] => {
    if (year !== undefined) {
      const currentLaw = currentLawFor(path, year);
      const readDate = yearReadDate(year, countryId);
      return [
        {
          currentLaw,
          values: shownColumns.map((column) => cellOn(column, path, readDate, currentLaw)),
        },
      ];
    }
    const intervalsByColumn = shownColumns.map((column) => column.values.get(path) ?? []);
    // A list's change depends on current law's list that day, so its rows
    // split where that changes, and read the law on their first day.
    const list = intervalsByColumn.flat().some((interval) => Array.isArray(interval.value));
    const lawLists = list ? datedLawLists(path) : undefined;
    const lawDates = lawLists
      ? listChangeDates(lawLists)
      : list
        ? recordedListChangeDates(path)
        : [];
    const periods = datedPeriods(intervalsByColumn, lawDates);
    if (periods.length === 0) {
      // A parameter set with no dated values: current law alone, this year.
      const currentLaw = currentLawFor(path, CURRENT_YEAR);
      return [
        { currentLaw, values: shownColumns.map(() => ({ value: undefined, currentLaw: false })) },
      ];
    }
    return periods.map((period) => {
      // Current law where the change starts, not today.
      const currentLaw = lawLists
        ? intervalValueAt(new ValueIntervalCollection(lawLists).getIntervals(), period.startDate)
        : currentLawFor(path, period.startDate.slice(0, 4), period.startDate);
      return {
        period,
        currentLaw,
        values: shownColumns.map((column) => {
          const own = column.values
            .get(path)
            ?.find(
              (interval) =>
                interval.startDate === period.startDate && interval.endDate === period.endDate
            );
          return own
            ? { value: own.value, currentLaw: false }
            : cellOn(column, path, period.startDate, currentLaw);
        }),
      };
    });
  };

  const parameterGroup = (path: string): ParameterGroup => {
    const recordedProvision = recordedByPath.get(path);
    // A parameter the metadata holds without a label of its own would take
    // its parent's name: its path names it instead.
    const breadcrumb = metadata[path]?.label
      ? parameterBreadcrumb(path, metadata)
      : metadata[path]
        ? path
        : recordedProvision?.breadcrumb || path;
    const labelled = breadcrumb !== path;
    const rows = rowsFor(path);
    const list = rows.some(
      (row) => Array.isArray(row.currentLaw) || row.values.some((cell) => Array.isArray(cell.value))
    );
    return {
      key: path,
      name: labelled ? reportProvisionName({ path, breadcrumb }) : path,
      detail:
        metadata[path]?.description ||
        (labelled ? breadcrumb.split(' → ').slice(0, -1).join(' → ') : '') ||
        undefined,
      breadcrumb,
      unlabelled: !labelled,
      unit: metadata[path]?.unit ?? recordedProvision?.unit ?? null,
      list,
      // The tracker recorded no law before the bill: today's law, which
      // billReportProvisions falls back to, is the bill's own.
      priorLawUnknown:
        priorLawBaseline && !!recordedProvision && !recordedProvision.baselineIntervals,
      rows,
    };
  };

  // A tracker row has no dates of its own: it takes those of the parameters
  // it names, or the bill's when every parameter shares one range.
  const parameterSpans = [...(shownColumns[0]?.values.entries() ?? [])].flatMap(
    ([path, intervals]) => {
      const span = combinedSpan(intervals);
      return span ? [{ path, span }] : [];
    }
  );
  const sharedSpan =
    parameterSpans.length > 0 &&
    parameterSpans.every(
      ({ span }) =>
        span.startDate === parameterSpans[0].span.startDate &&
        span.endDate === parameterSpans[0].span.endDate
    )
      ? parameterSpans[0].span
      : undefined;
  const changeDates = (change: BillChange): Span | undefined => {
    const named = change.parameter
      ? parameterSpans.filter(({ path }) => changeNamesPath(change.parameter!, path))
      : [];
    return combinedSpan(named.map(({ span }) => span)) ?? sharedSpan;
  };

  const scored = Boolean(billChanges && billChanges.length > 0);
  const groups: ParameterGroup[] = scored
    ? billChanges!.map((change, index) => ({
        key: `${change.label}-${index}`,
        name: change.label,
        detail: change.explanation,
        section: change.section,
        unit: null,
        rows: [],
        written: { before: change.before, after: change.after, dates: changeDates(change) },
      }))
    : parameterNames(shownColumns).map(parameterGroup);

  // A table in a grid records itself while it loads and once it has rows, so
  // the grid knows when it holds more than one table to line up, and the
  // others keep the grid's layout while it loads. One loaded with nothing to
  // show, or that failed, does not, nor does a failed one read again ("Try
  // again") until it has rows: its last finished read is kept for that.
  const [lastFinishedStatus, setLastFinishedStatus] = useState<Exclude<
    PolicyValuesStatus,
    'loading'
  > | null>(status === 'loading' ? null : status);
  if (status !== 'loading' && status !== lastFinishedStatus) {
    setLastFinishedStatus(status);
  }
  const takesPartInGrid =
    (status === 'loading' && lastFinishedStatus !== 'error') ||
    (status === 'ready' && groups.length > 0);
  useLayoutEffect(
    () => (takesPartInGrid ? registerInGrid?.(gridTableId, ownValueColumns) : undefined),
    [takesPartInGrid, registerInGrid, gridTableId, ownValueColumns]
  );

  const frame = (content: ReactNode) =>
    title ? (
      <ReportCard title={title} icon={IconAdjustmentsHorizontal}>
        {content}
      </ReportCard>
    ) : (
      content
    );

  if (status === 'error') {
    return frame(<ErrorState compact title="Could not load the parameters" onRetry={onRetry} />);
  }
  // App v3's own pages draw nothing until the changes are known. A published
  // report's page says that its table is on its way.
  if (status === 'loading' && groups.length === 0 && tableStyles.article) {
    return frame(<ProvisionSkeleton count={3} />);
  }
  if (groups.length === 0) {
    return emptyText
      ? frame(
          <p
            style={{
              margin: 0,
              fontSize: typography.fontSize.sm,
              fontStyle: 'italic',
              color: colors.text.tertiary,
            }}
          >
            {emptyText}
          </p>
        )
      : null;
  }
  // The tracker's write-up needs no metadata; rows read from parameters do.
  if (status === 'loading' && !scored) {
    return frame(<ProvisionSkeleton count={groups.length} />);
  }

  const showsPriorLawNote = priorLawBaseline && !scored && groups.some((g) => g.priorLawUnknown);
  const valueHeadings = shownColumns.map((column) => column.heading);
  // A heading sits over its values: on the left only where they are all lists.
  const valueHeaderCell: React.CSSProperties = {
    ...headerCell,
    textAlign: groups.every((group) => group.list) ? 'left' : 'right',
  };

  /** A list, an option a row by label, or, with `law`, what it changes in that list. */
  const listContent = (group: ParameterGroup, list: string[], law?: string[]): ReactNode =>
    inPageCountry ? (
      <ListText
        path={group.key}
        list={list}
        comparedWith={law}
        otherLists={group.rows.flatMap((row) => [
          row.currentLaw,
          ...row.values.map((cell) => cell.value),
        ])}
      />
    ) : (
      <ListBlocks words={CODES} list={list} comparedWith={law} />
    );

  /** A cell's text or element, and the same for the narrow fold. */
  const currentLawCell = (group: ParameterGroup, row: PeriodRow): ReactNode => {
    if (group.priorLawUnknown || row.currentLaw === undefined) {
      return '—';
    }
    if (group.list) {
      const list = listEntries(row.currentLaw);
      return list ? listContent(group, list) : '—';
    }
    return currentLawText(row.currentLaw, group.unit, countryId);
  };
  const valueCellContent = (group: ParameterGroup, row: PeriodRow, cell: CellValue): ReactNode => {
    if (group.list) {
      // A list reads as what the policy takes out of current law and puts in.
      if (cell.currentLaw) {
        return NO_CHANGE;
      }
      const list = listEntries(cell.value);
      if (list) {
        return listContent(
          group,
          list,
          group.priorLawUnknown ? undefined : listEntries(row.currentLaw)
        );
      }
    }
    return cell.currentLaw
      ? currentLawText(cell.value, group.unit, countryId)
      : displayValue(cell.value, group.unit, countryId);
  };

  /**
   * The narrow screen's lines under a name. One column: current law, then
   * the value. Several, with dates: current law, then each column's value
   * in turn; when the first is what the others are compared with (a
   * custom baseline), its value, then the others', then current law in
   * brackets. Several in a year: each value after its column's heading.
   * A list's options take a row each, so current law's list, then each
   * column's, sit under their headings. The policies' values are teal and
   * bold, as in the columns; what they are compared with is plain, as
   * current law is.
   */
  const comparedFirst = dated && shownColumns.length > 1 && shownColumns[0].comparedWith;
  const foldFor = (group: ParameterGroup) => {
    if (group.written) {
      return [
        <span key="values" className={NARROW_ONLY} style={foldLine}>
          {group.written.before} → <span style={newValue}>{group.written.after}</span>
        </span>,
        group.written.dates && (
          <span key="dates" className={DATES_NARROW} style={foldDates}>
            {spanText(group.written.dates)}
          </span>
        ),
      ];
    }
    return group.rows.map((row, rowIndex) => {
      const law = currentLawCell(group, row);
      const contents = row.values.map((cell) => valueCellContent(group, row, cell));
      return (
        <span
          key={rowIndex}
          // A list's second period stands apart from the first's dates.
          style={
            group.list && rowIndex > 0 ? { display: 'block', marginTop: spacing.md } : undefined
          }
        >
          {group.list ? (
            [currentLawHeading, ...valueHeadings].map((heading, index) => (
              <span key={index} className={NARROW_ONLY} style={foldLine}>
                <span style={foldHeading}>{heading}</span>
                <span
                  style={{
                    display: 'block',
                    ...(index === 0 || shownColumns[index - 1].comparedWith ? undefined : newValue),
                  }}
                >
                  {index === 0 ? law : contents[index - 1]}
                </span>
              </span>
            ))
          ) : comparedFirst ? (
            <span className={NARROW_ONLY} style={foldLine}>
              {contents.map((content, index) => (
                <Fragment key={index}>
                  {index > 0 && ' → '}
                  {shownColumns[index].comparedWith ? (
                    content
                  ) : (
                    <span style={newValue}>{content}</span>
                  )}
                </Fragment>
              ))}
              {` (${lowerFirst(currentLawHeading)}: `}
              {law})
            </span>
          ) : shownColumns.length === 1 || dated ? (
            <span className={NARROW_ONLY} style={foldLine}>
              {law}
              {contents.map((content, index) => (
                <Fragment key={index}>
                  {' → '}
                  {shownColumns[index].comparedWith ? (
                    content
                  ) : (
                    <span style={newValue}>{content}</span>
                  )}
                </Fragment>
              ))}
            </span>
          ) : (
            <>
              <span className={NARROW_ONLY} style={foldLine}>
                {`${currentLawHeading}: `}
                {law}
              </span>
              {valueHeadings.map((heading, index) => (
                <span key={index} className={NARROW_ONLY} style={foldLine}>
                  {heading}:{' '}
                  {shownColumns[index].comparedWith ? (
                    contents[index]
                  ) : (
                    <span style={newValue}>{contents[index]}</span>
                  )}
                </span>
              ))}
            </>
          )}
          {row.period && (
            <span className={DATES_NARROW} style={foldDates}>
              {spanText(row.period)}
            </span>
          )}
        </span>
      );
    });
  };

  const nameCell = (group: ParameterGroup, rowSpan: number) => (
    <th
      scope="row"
      rowSpan={rowSpan > 1 ? rowSpan : undefined}
      style={tableStyles.rowName({
        ...bodyCell,
        paddingLeft: 0,
        textAlign: 'left',
        fontWeight: typography.fontWeight.normal,
      })}
    >
      <span
        title={group.breadcrumb}
        style={{
          display: 'block',
          fontWeight: typography.fontWeight.medium,
          color: colors.text.primary,
          // A dotted path wraps rather than running into the next column.
          overflowWrap: group.unlabelled ? 'anywhere' : undefined,
        }}
      >
        {group.name}
      </span>
      {group.detail && (
        <span
          style={{
            display: 'block',
            marginTop: 2,
            lineHeight: typography.lineHeight.relaxed,
            color: colors.text.secondary,
          }}
        >
          {group.detail}
        </span>
      )}
      {group.section && (
        <span
          style={{
            display: 'block',
            marginTop: 2,
            fontSize: typography.fontSize.xs,
            color: colors.text.tertiary,
          }}
        >
          {group.section}
        </span>
      )}
      {/* Narrow screens: the values and dates under the name, not in columns. */}
      {foldFor(group)}
    </th>
  );

  const dateCells = (period: Span | undefined, padding?: React.CSSProperties) =>
    dated && (
      <>
        <td
          className={DATES_WIDE}
          style={tableStyles.cell({ ...bodyCell, ...padding, ...dateCell })}
        >
          {period ? startText(period) : '—'}
        </td>
        <td
          className={DATES_WIDE}
          style={tableStyles.cell({ ...bodyCell, ...padding, ...dateCell, paddingRight: 0 })}
        >
          {period ? endText(period.endDate) : '—'}
        </td>
      </>
    );

  // Without dates, the last value column ends the row.
  const lastColumnPadding = dated ? undefined : { paddingRight: 0 };

  return frame(
    <>
      {showsPriorLawNote && (
        <p
          style={{
            margin: 0,
            fontSize: typography.fontSize.sm,
            lineHeight: typography.lineHeight.relaxed,
            color: colors.text.secondary,
          }}
        >
          The values this bill sets. The estimates compare them with the law before the bill.
        </p>
      )}
      <ReportTableScroll>
        <table
          aria-label={title ?? label ?? 'Parameters'}
          style={tableStyles.table({
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: typography.fontSize.sm,
            fontFamily: typography.fontFamily.primary,
            ...(inGrid ? { tableLayout: 'fixed' } : undefined),
          })}
        >
          {inGrid && (
            <colgroup>
              <col />
              {Array.from({ length: ownValueColumns + blankColumnCount }, (_unused, index) => (
                <col
                  key={index}
                  className={GRID_COLUMN}
                  style={{ width: GRID_VALUE_COLUMN_WIDTH }}
                />
              ))}
              {dated &&
                ['start', 'end'].map((date) => (
                  <col
                    key={date}
                    className={GRID_DATE_COLUMN}
                    style={{ width: GRID_DATE_COLUMN_WIDTH }}
                  />
                ))}
            </colgroup>
          )}
          <thead>
            <tr style={transparentRow}>
              <th
                scope="col"
                style={tableStyles.head({ ...headerCell, textAlign: 'left', paddingLeft: 0 })}
              >
                Change
              </th>
              <th scope="col" className={WIDE_ONLY} style={tableStyles.head(valueHeaderCell)}>
                {currentLawHeading}
              </th>
              {blankCells('heading')}
              {valueHeadings.map((heading, index) => (
                <th
                  key={index}
                  scope="col"
                  className={WIDE_ONLY}
                  style={tableStyles.head({
                    ...valueHeaderCell,
                    // In a column grid, a policy's heading may wrap, to keep within its width.
                    ...(inGrid || heading.length > LONG_POLICY_HEADING
                      ? longPolicyHeading
                      : undefined),
                    ...(index === valueHeadings.length - 1 ? lastColumnPadding : undefined),
                  })}
                >
                  {heading}
                </th>
              ))}
              {dated && (
                <>
                  <th scope="col" className={DATES_WIDE} style={tableStyles.head(headerCell)}>
                    Start
                  </th>
                  <th
                    scope="col"
                    className={DATES_WIDE}
                    style={tableStyles.head({ ...headerCell, paddingRight: 0 })}
                  >
                    End
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {groups.map((group, groupIndex) =>
              group.written ? (
                <tr
                  key={group.key}
                  style={tableStyles.row(groupIndex, {
                    ...transparentRow,
                    borderTop: `1px solid ${colors.border.light}`,
                  })}
                >
                  {nameCell(group, 1)}
                  <td
                    className={WIDE_ONLY}
                    style={{
                      ...tableStyles.cell({ ...bodyCell, ...valueCell }),
                      color: colors.text.secondary,
                    }}
                  >
                    {group.written.before}
                  </td>
                  {blankCells(group.key)}
                  {valueHeadings.map((_heading, index) => (
                    <td
                      key={index}
                      className={WIDE_ONLY}
                      style={{
                        ...tableStyles.cell({ ...bodyCell, ...valueCell }),
                        color: colors.primary[700],
                        fontWeight: typography.fontWeight.semibold,
                      }}
                    >
                      {index === 0 ? group.written!.after : '—'}
                    </td>
                  ))}
                  {dateCells(group.written.dates)}
                </tr>
              ) : (
                group.rows.map((row, rowIndex) => (
                  <tr
                    key={`${group.key}-${rowIndex}`}
                    style={{
                      // A parameter's dated rows share one stripe in an article.
                      ...tableStyles.row(groupIndex, {
                        ...transparentRow,
                        borderTop: rowIndex === 0 ? `1px solid ${colors.border.light}` : undefined,
                      }),
                      ...(rowIndex < group.rows.length - 1 ? fitRow : undefined),
                    }}
                  >
                    {rowIndex === 0 && nameCell(group, group.rows.length)}
                    <td
                      className={WIDE_ONLY}
                      style={{
                        ...tableStyles.cell({
                          ...bodyCell,
                          ...rowPadding(rowIndex, group.rows.length, group.list),
                          ...valueCell,
                          ...(group.list ? listCell : undefined),
                        }),
                        ...plainValue,
                      }}
                    >
                      {currentLawCell(group, row)}
                    </td>
                    {blankCells(`${group.key}-${rowIndex}`)}
                    {row.values.map((cell, index) => (
                      <td
                        key={index}
                        className={WIDE_ONLY}
                        style={{
                          ...tableStyles.cell({
                            ...bodyCell,
                            ...rowPadding(rowIndex, group.rows.length, group.list),
                            ...valueCell,
                            ...(group.list ? listCell : undefined),
                            ...(index === row.values.length - 1 ? lastColumnPadding : undefined),
                          }),
                          ...(shownColumns[index].comparedWith ? plainValue : newValue),
                        }}
                      >
                        {valueCellContent(group, row, cell)}
                      </td>
                    ))}
                    {dateCells(row.period, rowPadding(rowIndex, group.rows.length, group.list))}
                  </tr>
                ))
              )
            )}
          </tbody>
        </table>
      </ReportTableScroll>
    </>
  );
}
