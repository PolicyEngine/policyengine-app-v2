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
import IndexedTo, { INDEXED_TO } from '@/components/flagship/IndexedTo';
import IndexedValues, { type IndexedParameter } from '@/components/flagship/IndexedValues';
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
import {
  changeDateLabel,
  dayLabel,
  reportProvisionName,
  reportYearLabel,
} from '@/libs/flagship/draftLabels';
import { listWords, NO_CHANGE } from '@/libs/flagship/nameLabels';
import { sameNames } from '@/libs/flagship/nameList';
import { currentLawIn } from '@/libs/flagship/reportProvenance';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { indexingOfProvision } from '@/libs/flagship/storedPolicyValues';
import { indexNames, valuesByYear } from '@/libs/flagship/uprating';
import type { RootState } from '@/store';
import type { Policy } from '@/types/ingredients/Policy';
import type {
  ParameterMetadata,
  ParameterMetadataCollection,
} from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';
import {
  effectiveIntervals,
  shiftedDate,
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
 * Report provisions as a column: each provision's dated values, as its
 * policy stores them where one is indexed, or its one value from this year on
 * (`provisionIntervals`).
 */
export function provisionsColumn(
  provisions: ReadonlyArray<
    Pick<RunReportProvision, 'path' | 'value' | 'intervals' | 'storedIntervals'>
  >,
  heading: string
): PolicyValuesColumn {
  return {
    heading,
    parameters: provisions.map((provision) => ({
      name: provision.path,
      values: provision.storedIntervals ?? provisionIntervals(provision),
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

/** What a value is indexed to: a name, which may wrap. */
const indexCell: React.CSSProperties = {
  textAlign: 'right',
  maxWidth: 180,
  color: colors.text.secondary,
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
  /** What an indexed value grows with, by its parameter path or `current_law`. */
  index?: string;
  /** The year `value` is the amount of, where it has grown since by an index that is not loaded. */
  amountYear?: number;
}

/** A value on a date, by the dates' text: ValueIntervalCollection.getValueAtDate throws on a date it can't read. */
const inForceOn = (intervals: ValueInterval[] | undefined, date: string) =>
  intervals?.find((interval) => interval.startDate <= date && date <= interval.endDate);

/**
 * The cell of a value the policy sets, on a date it covers. An indexed one
 * reads as it has grown to by then, which `byYear` says where its index is
 * loaded.
 */
function policyCell(interval: ValueInterval, date: string, byYear?: ValueInterval[]): CellValue {
  const settings = indexingOfProvision(interval);
  if (!settings) {
    return { value: interval.value, currentLaw: false };
  }
  const grown = inForceOn(byYear, date);
  const hasGrown = settings.growthStart <= Number(date.slice(0, 4));
  return {
    value: grown ? grown.value : interval.value,
    currentLaw: false,
    index: settings.growth,
    ...(!grown && hasGrown && { amountYear: settings.growthBase }),
  };
}

/** One row of a parameter: a dated value. */
interface PeriodRow {
  /** Its dates; absent for a parameter set with no dated values. */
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
  /** Each parameter's dated values, an indexed one as one value. */
  values: Map<string, ValueInterval[]>;
  /** The parameters with an indexed value: its value in each year, where its index is loaded. */
  byYear: Map<string, ValueInterval[]>;
  /** Some value is indexed: an "Indexed to" column follows this one. */
  indexed: boolean;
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

const isIndexed = ({ indexing }: ValueInterval) => indexing !== undefined;

/** A column's values by parameter, in a form two columns with the same values share. */
function columnKey(values: Map<string, ValueInterval[]>): string {
  return JSON.stringify(
    [...values.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, intervals]) => [
        name,
        intervals.map((interval) => [
          interval.startDate,
          interval.endDate,
          interval.value,
          // By what it says: two policies can state one indexing differently.
          indexingOfProvision(interval),
        ]),
      ])
  );
}

/**
 * The columns to show: those holding the same values share one, under each
 * heading, unless `join` is false, when each keeps its own.
 */
function joinEqualColumns(
  columns: PolicyValuesColumn[],
  metadata: ParameterMetadataCollection,
  countryId: string,
  join = true
): ShownColumn[] {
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
  return shown.map(({ headings, values, comparedWith }) => {
    const indexed = [...values].filter(([, intervals]) => intervals.some(isIndexed));
    return {
      heading: headings.join(' / '),
      values,
      byYear: new Map(
        indexed
          .map(([name, intervals]): [string, ValueInterval[]] => [
            name,
            valuesByYear(name, intervals, metadata, countryId),
          ])
          // Without its index, an indexed value stays as stored.
          .filter(([, intervals]) => !intervals.some(isIndexed))
      ),
      indexed: indexed.length > 0,
      comparedWith,
    };
  });
}

/** Every parameter a column sets, once each, in the order the columns give them. */
function parameterNames(columns: ShownColumn[]): string[] {
  return [...new Set(columns.flatMap((column) => [...column.values.keys()]))];
}

/** `text` with its first letter lower case: "Current law" reads "current law" in brackets. */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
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

/** What a table in a column grid shows between its name and date columns. */
interface GridColumns {
  /**
   * Its value columns, the first (current law's) included, with any "Indexed
   * to" that stands before the last of them.
   */
  valueColumns: number;
  /** Whether "Indexed to" follows its last value column. */
  endsIndexed: boolean;
}

/** The tables of one column grid: how many there are, and the most columns one shows. */
interface ColumnGrid extends GridColumns {
  /** How many tables take part in the grid: with one alone, it has nothing to line up with. */
  tables: number;
  /** Records the columns a table shows; the function it returns takes that away. */
  register: (tableId: string, columns: GridColumns) => () => void;
}

const ColumnGridContext = createContext<ColumnGrid | null>(null);

/** A value column's width in a column grid, which holds a heading such as "Default value" and a value. */
const GRID_VALUE_COLUMN_WIDTH = '9rem';

/** A column of a column grid: wide screens only, as its cells are. */
const GRID_COLUMN = 'tw:hidden tw:sm:table-column tw:@max-[48rem]/article:hidden';

/** A date column's width in a column grid, which holds "Jan 1, 2026" or "No end date". */
const GRID_DATE_COLUMN_WIDTH = '7rem';

/** The width in a column grid of the "Indexed to" that follows the last value column. */
const GRID_INDEX_COLUMN_WIDTH = '7rem';

/** A date column of a column grid: from the width at which the dates show (`DATES_WIDE`). */
const GRID_DATE_COLUMN = 'tw:hidden tw:md:table-column tw:@max-[62rem]/article:hidden';

/**
 * Lays the tables inside it on one column grid, so that each value column
 * sits under the one above: every value column has one width, and a table
 * with fewer value columns than the widest leaves blank columns after its
 * first. The first value column (current law, or a dynamic's default) and
 * the last (the reform) are then aligned in every table, and so are the
 * dates ("Start" and "End"), which each have one width too. Where a table's
 * reform is indexed, the others leave a blank column under its "Indexed to". A table
 * takes part while it loads and once it has rows: one alone, such as a
 * report's "Policy changes" with no "Model assumptions" after it, or beside
 * a table that loaded with nothing to show or failed, is laid out as
 * outside a grid. Columns with the same values keep their own headings and
 * columns, not one joined heading ("Baseline / After"). The policies'
 * headings may wrap, so a baseline's name keeps within its column.
 */
export function PolicyValuesGrid({ children }: { children: ReactNode }) {
  const [columnsByTable, setColumnsByTable] = useState<Record<string, GridColumns>>({});
  const register = useCallback((tableId: string, columns: GridColumns) => {
    setColumnsByTable((byTable) => ({ ...byTable, [tableId]: columns }));
    return () =>
      setColumnsByTable((byTable) => {
        const remaining = { ...byTable };
        delete remaining[tableId];
        return remaining;
      });
  }, []);
  const shown = Object.values(columnsByTable);
  const tables = shown.length;
  const valueColumns = Math.max(0, ...shown.map((columns) => columns.valueColumns));
  const endsIndexed = shown.some((columns) => columns.endsIndexed);
  const grid = useMemo(
    () => ({ tables, valueColumns, endsIndexed, register }),
    [tables, valueColumns, endsIndexed, register]
  );
  return <ColumnGridContext.Provider value={grid}>{children}</ColumnGridContext.Provider>;
}

/**
 * A policy's values beside current law, read only, in the economy report's
 * form: each change's name with the parameter's description under it,
 * current law, a column for each policy, then when each value starts and
 * ends. A parameter has a row for each period between the dates its
 * values start and end in any column, read against current law in the
 * period's start year. A column shows current law where its policy sets
 * nothing. On a narrow screen the values and dates fold under the name.
 *
 * An indexed value is one row: its amount when it starts, then what it is
 * indexed to in a column after its policy's. The index opens a chart under
 * the table of how it grows (`IndexedValues`).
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
  /** The parameter whose indexed values show under the table. */
  const [openIndexedPath, setOpenIndexedPath] = useState<string | null>(null);
  // Dates as the country writes them: "Jan 1, 2026" in the US; in the UK,
  // the tax year ("2026-27") for a change from a year's start, else "1 Apr 2026".
  const dateText = (date: string) => changeDateLabel(date, countryId);
  // A UK period that ends before 6 April ends before the tax year a change
  // from 1 January reads as: it starts on "1 Jan 2026", not in "2026-27".
  const endsBeforeTaxYear = ({ startDate, endDate }: Span) =>
    countryId === 'uk' && endDate < `${startDate.slice(0, 4)}-04-06`;
  const startText = (span: Span) =>
    endsBeforeTaxYear(span) ? dayLabel(span.startDate, countryId) : dateText(span.startDate);
  const endText = (date: string) => (date === FOREVER ? 'No end date' : dateText(date));
  const spanText = (span: Span) =>
    span.endDate === FOREVER
      ? `From ${startText(span)}`
      : `${startText(span)} – ${dateText(span.endDate)}`;

  // The variables that name a list's entries are this country's: another's lists keep their codes.
  const inPageCountry = countryId === pageCountryId;

  // In a column grid (`PolicyValuesGrid`), a table gives its value and date
  // columns the grid's widths, and leaves blank columns after its first
  // value column when another table in the grid shows more. It records its
  // count before the browser draws, so no table is drawn once without its
  // blank columns.
  // Its columns keep their own headings, so a heading sits in the same place
  // in every table of the grid.
  const grid = useContext(ColumnGridContext);
  const inGrid = grid !== null && grid.tables > 1;
  const shownColumns = joinEqualColumns(columns, metadata, countryId, !inGrid);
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
  const scored = Boolean(billChanges && billChanges.length > 0);
  // The tracker's write-up of a bill has its own words for each change, without an index.
  const showsIndex = shownColumns.map((column) => column.indexed && !scored);
  const endsIndexed = showsIndex.at(-1) ?? false;
  const ownValueColumns =
    1 + shownColumns.length + showsIndex.slice(0, -1).filter((shown) => shown).length;
  const registerInGrid = grid?.register;
  const blankColumnCount = inGrid ? Math.max(0, grid.valueColumns - ownValueColumns) : 0;
  const blankCell = (key: string) => <td key={key} aria-hidden className={WIDE_ONLY} />;
  const blankCells = (rowKey: string) =>
    Array.from({ length: blankColumnCount }, (_unused, index) =>
      blankCell(`${rowKey}-blank-${index}`)
    );
  // Another table's "Indexed to" stands over a blank column of this one.
  const gridEndsIndexed = inGrid && grid.endsIndexed;
  const blankIndexCell = (rowKey: string) =>
    gridEndsIndexed && !endsIndexed && blankCell(`${rowKey}-blank-index`);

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
    lawYear: string,
    recordedDate: string = yearReadDate(lawYear, countryId)
  ): unknown => {
    const recordedProvision = recordedByPath.get(path);
    if (priorLawBaseline && recordedProvision) {
      return recordedLawOn(recordedProvision, recordedDate);
    }
    const values = metadata[path]?.values;
    if (values) {
      return currentLawIn(values, lawYear, countryId);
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
    const inForce = inForceOn(column.values.get(path), date);
    return inForce?.value === undefined
      ? { value: currentLaw, currentLaw: true }
      : policyCell(inForce, date, column.byYear.get(path));
  };

  const rowsFor = (path: string): PeriodRow[] => {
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
            ? policyCell(own, period.startDate, column.byYear.get(path))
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
    () =>
      takesPartInGrid
        ? registerInGrid?.(gridTableId, { valueColumns: ownValueColumns, endsIndexed })
        : undefined,
    [takesPartInGrid, registerInGrid, gridTableId, ownValueColumns, endsIndexed]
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
    if (cell.currentLaw) {
      return currentLawText(cell.value, group.unit, countryId);
    }
    const text = displayValue(cell.value, group.unit, countryId);
    return cell.amountYear === undefined
      ? text
      : `${text} in ${reportYearLabel(String(cell.amountYear), countryId)}`;
  };
  /** A value's index, which opens the parameter's indexed values where they are known. */
  const indexedToCell = (group: ParameterGroup, cell: CellValue): ReactNode => {
    if (!cell.index) {
      return '—';
    }
    const indexed = indexedParameters.find(({ path }) => path === group.key);
    const open = openIndexedPath === group.key;
    return (
      <IndexedTo
        names={indexNames(cell.index, countryId, metadata)}
        link={
          indexed && {
            parameter: indexed.label,
            open,
            onToggle: () => setOpenIndexedPath(open ? null : group.key),
          }
        }
      />
    );
  };

  /** The law a parameter's values change, by date, for a chart; undefined where it is not known. */
  const lawOverTime = (group: ParameterGroup): ValueIntervalCollection | undefined => {
    if (group.priorLawUnknown) {
      return undefined;
    }
    const recordedLaw = recordedByPath.get(group.key)?.baselineIntervals;
    const law =
      priorLawBaseline && recordedLaw ? recordedLaw : (metadata[group.key]?.values ?? recordedLaw);
    return law && Object.keys(law).length > 0 ? new ValueIntervalCollection(law) : undefined;
  };

  /** Whether a row runs from a year's start to its end, or has no end. */
  const isWholeYear = ({ startDate, endDate }: Span): boolean => {
    // A UK tax year starts on 6 April, and goes by its label from there too.
    const yearStarts = countryId === 'uk' ? ['01-01', '04-06'] : ['01-01'];
    return (
      yearStarts.includes(startDate.slice(5)) &&
      (endDate === FOREVER || endDate === `${startDate.slice(0, 4)}-12-31`)
    );
  };

  /** "2027", "2100 onward", or, for part of a year, its dates or its one day. */
  const yearText = (period: Span): string => {
    if (isWholeYear(period)) {
      const label = reportYearLabel(period.startDate.slice(0, 4), countryId);
      return period.endDate === FOREVER ? `${label} onward` : label;
    }
    return period.startDate === period.endDate ? startText(period) : spanText(period);
  };

  /**
   * A parameter's values as text, a row for each year in which a column sets
   * it, up to the last in which a value or current law changes.
   */
  const yearRows = (group: ParameterGroup, valuesOfColumns: ValueInterval[][]) => {
    const yearOf = (date: string) => Number(date.slice(0, 4));
    const law = lawOverTime(group);
    const values = valuesOfColumns.flat();
    const firstYear = Math.min(...values.map(({ startDate }) => yearOf(startDate)));
    const lastYear = Math.max(
      ...values.map(({ startDate, endDate }) => yearOf(endDate === FOREVER ? startDate : endDate)),
      ...(law?.getAllStartDates() ?? []).map(yearOf)
    );
    const yearStarts = Array.from(
      { length: lastYear - firstYear + 1 },
      (_unused, index) => `${firstYear + index}-01-01`
    );
    return datedPeriods(valuesOfColumns, yearStarts).map((period) => {
      const { startDate } = period;
      // Current law can change after a row for only part of a year has ended, so
      // that row reads it on the first day its label names: "2028-29" starts on 6 April.
      const namedByTaxYear =
        countryId === 'uk' && startDate.endsWith('-01-01') && !endsBeforeTaxYear(period);
      const lawDate = namedByTaxYear ? `${startDate.slice(0, 4)}-04-06` : startDate;
      const lawThen = isWholeYear(period) ? undefined : law?.getValueAtDate(lawDate);
      const currentLaw = lawThen ?? currentLawFor(group.key, startDate.slice(0, 4), startDate);
      const lawText =
        group.priorLawUnknown || currentLaw === undefined
          ? '—'
          : currentLawText(currentLaw, group.unit, countryId);
      return {
        year: yearText(period),
        values: [
          lawText,
          ...valuesOfColumns.map((ownValues) => {
            const inForce = inForceOn(ownValues, startDate);
            return inForce ? displayValue(inForce.value, group.unit, countryId) : lawText;
          }),
        ],
      };
    });
  };

  // The parameters whose values in each year are known in every column.
  const indexedParameters: IndexedParameter[] = scored
    ? []
    : groups.flatMap((group) => {
        const path = group.key;
        const indexedIn = shownColumns.filter((column) => column.values.get(path)?.some(isIndexed));
        if (indexedIn.length === 0 || indexedIn.some((column) => !column.byYear.has(path))) {
          return [];
        }
        const valuesOfColumns = shownColumns.map(
          (column) => column.byYear.get(path) ?? column.values.get(path) ?? []
        );
        return [
          {
            path,
            // Two parameters with one name go by their places in the model.
            label:
              groups.filter(({ name }) => name === group.name).length > 1
                ? (group.breadcrumb ?? group.detail ?? path)
                : group.name,
            metadata:
              metadata[path] ?? ({ parameter: path, unit: group.unit } as ParameterMetadata),
            law: lawOverTime(group),
            policies: shownColumns.flatMap(({ heading }, index) =>
              valuesOfColumns[index].length > 0 ? [{ heading, values: valuesOfColumns[index] }] : []
            ),
            yearRows: () => yearRows(group, valuesOfColumns),
          },
        ];
      });
  const openIndexed = indexedParameters.find(({ path }) => path === openIndexedPath);

  /**
   * The narrow screen's lines under a name. One column: current law, then
   * the value. Several: current law, then each column's value in turn;
   * when the first is what the others are compared with (a custom
   * baseline), its value, then the others', then current law in brackets.
   * A list's options take a row each, so current law's list, then each
   * column's, sit under their headings. The policies' values are teal and
   * bold, as in the columns; what they are compared with is plain, as
   * current law is.
   */
  const comparedFirst = shownColumns.length > 1 && shownColumns[0].comparedWith;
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
          ) : (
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
          )}
          {row.values.map(
            (cell, index) =>
              cell.index && (
                <span key={`index-${index}`} className={NARROW_ONLY} style={foldDates}>
                  {row.values.length > 1
                    ? `${valueHeadings[index]}: ${lowerFirst(INDEXED_TO)} `
                    : `${INDEXED_TO} `}
                  {indexedToCell(group, cell)}
                </span>
              )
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

  const dateCells = (period: Span | undefined, padding?: React.CSSProperties) => (
    <>
      <td className={DATES_WIDE} style={tableStyles.cell({ ...bodyCell, ...padding, ...dateCell })}>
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
              {gridEndsIndexed && (
                <col className={GRID_COLUMN} style={{ width: GRID_INDEX_COLUMN_WIDTH }} />
              )}
              {['start', 'end'].map((date) => (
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
                <Fragment key={index}>
                  <th
                    scope="col"
                    className={WIDE_ONLY}
                    style={tableStyles.head({
                      ...valueHeaderCell,
                      // In a column grid, a policy's heading may wrap, to keep within its width.
                      ...(inGrid || heading.length > LONG_POLICY_HEADING
                        ? longPolicyHeading
                        : undefined),
                    })}
                  >
                    {heading}
                  </th>
                  {showsIndex[index] && (
                    <th scope="col" className={WIDE_ONLY} style={tableStyles.head(headerCell)}>
                      {INDEXED_TO}
                    </th>
                  )}
                </Fragment>
              ))}
              {blankIndexCell('heading')}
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
                  {blankIndexCell(group.key)}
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
                      <Fragment key={index}>
                        <td
                          className={WIDE_ONLY}
                          style={{
                            ...tableStyles.cell({
                              ...bodyCell,
                              ...rowPadding(rowIndex, group.rows.length, group.list),
                              ...valueCell,
                              ...(group.list ? listCell : undefined),
                            }),
                            ...(shownColumns[index].comparedWith ? plainValue : newValue),
                          }}
                        >
                          {valueCellContent(group, row, cell)}
                        </td>
                        {showsIndex[index] && (
                          <td
                            className={WIDE_ONLY}
                            style={tableStyles.cell({
                              ...bodyCell,
                              ...rowPadding(rowIndex, group.rows.length, group.list),
                              ...indexCell,
                            })}
                          >
                            {indexedToCell(group, cell)}
                          </td>
                        )}
                      </Fragment>
                    ))}
                    {blankIndexCell(`${group.key}-${rowIndex}`)}
                    {dateCells(row.period, rowPadding(rowIndex, group.rows.length, group.list))}
                  </tr>
                ))
              )
            )}
          </tbody>
        </table>
      </ReportTableScroll>
      {openIndexed && (
        <IndexedValues
          parameter={openIndexed}
          headings={[currentLawHeading, ...valueHeadings]}
          named={groups.length > 1}
        />
      )}
    </>
  );
}
