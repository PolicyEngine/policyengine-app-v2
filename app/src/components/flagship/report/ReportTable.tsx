import { useContext, type CSSProperties, type ReactNode } from 'react';
import { articleTableStyles, TableScroll } from '@/components/article/ArticleMarkdown';
import { blogSpacing } from '@/components/article/articleStyles';
import { useDisplayCategory } from '@/components/article/useDisplayCategory';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';
import { cn } from '@/lib/utils';

/**
 * The styles of a report's table. Each function is given what app v3's own
 * pages draw, and returns that there; on a published report's page it returns
 * what a research post's table has instead.
 */
export interface ReportTableStyles {
  /** Whether the table is on a published report's page. */
  article: boolean;
  table: (appStyle: CSSProperties) => CSSProperties;
  head: (appStyle: CSSProperties) => CSSProperties;
  cell: (appStyle: CSSProperties) => CSSProperties;
  /** A row's first cell, which names the row. */
  rowName: (appStyle: CSSProperties) => CSSProperties;
  /** A row of the body, counted from 0. */
  row: (index: number, appStyle?: CSSProperties) => CSSProperties | undefined;
}

const APP_STYLES: ReportTableStyles = {
  article: false,
  table: (appStyle) => appStyle,
  head: (appStyle) => appStyle,
  cell: (appStyle) => appStyle,
  rowName: (appStyle) => appStyle,
  row: (_index, appStyle) => appStyle,
};

/**
 * Columns that show from the small breakpoint up; below it the values fold
 * under the name. Each switch also follows a column narrower than the window
 * that the page is drawn in, the publish page's preview (ArticleColumn).
 */
export const WIDE_ONLY = 'tw:hidden tw:sm:table-cell tw:@max-[48rem]/article:hidden';
/** The values folded under the name, below the small breakpoint. */
export const NARROW_ONLY = 'tw:block tw:sm:hidden tw:@max-[48rem]/article:block';

export function useReportTableStyles({
  manyColumns = false,
}: {
  /** On a published report's page, uses the smaller type that a post's table has on a phone. */
  manyColumns?: boolean;
} = {}): ReportTableStyles {
  const { look } = useContext(ReportLookContext);
  const onPhone = useDisplayCategory() === 'mobile';
  const mobile = onPhone || manyColumns;
  if (look !== 'article') {
    return APP_STYLES;
  }
  return {
    article: true,
    table: () => ({ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }),
    // A cell that must stay on one line in the app, such as an amount, does here too.
    head: ({ whiteSpace }) => ({ ...articleTableStyles.head({ mobile }), whiteSpace }),
    cell: ({ whiteSpace }) => ({
      ...articleTableStyles.cell({ mobile, firstColumn: false }),
      whiteSpace,
    }),
    rowName: ({ whiteSpace }) => ({
      ...articleTableStyles.cell({ mobile, firstColumn: true }),
      whiteSpace,
      fontWeight: typography.fontWeight.normal,
    }),
    // A post counts its rows from the head.
    row: (index) => articleTableStyles.row(index + 1),
  };
}

/** Leaves as much space around a table in a figure as around a chart: less than a post's text has. */
const articleTableMargin = `calc(${spacing.lg} - ${blogSpacing.marginTop.table}px) 0`;

/** Lets a table wider than its card scroll within it: as a research post does, on a published report's page. */
export function ReportTableScroll({
  className,
  style = { overflowX: 'auto' },
  children,
}: {
  /** The scrolling box's class and style on app v3's own pages. */
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const { look } = useContext(ReportLookContext);
  return look === 'article' ? (
    <div style={{ margin: articleTableMargin }}>
      <TableScroll>{children}</TableScroll>
    </div>
  ) : (
    <div className={className} style={style}>
      {children}
    </div>
  );
}

const groupHeadCell: CSSProperties = {
  paddingBottom: spacing.sm,
  textAlign: 'right',
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
  whiteSpace: 'nowrap',
};

const groupBodyCell: CSSProperties = {
  paddingTop: spacing.md,
  paddingBottom: spacing.md,
  textAlign: 'right',
  verticalAlign: 'top',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
};

const GROUP_NAME_CELL = 'tw:px-0';
/** A value column's gap from the column before. */
const GROUP_VALUE_CELL = 'tw:pl-4 tw:md:pl-8 tw:pr-0';

/** A value column of a grouped table. */
export interface GroupedTableColumn {
  heading: ReactNode;
  /** Shows only on a wide page: on a phone the row's name says its value (NARROW_ONLY). */
  wideOnly?: boolean;
}

/**
 * A report's table whose rows come in groups, as "What changes" and
 * "Household inputs" have them: one table, so that every value column
 * stands over the same column in each of its groups.
 */
export function GroupedTable({ label, children }: { label: string; children: ReactNode }) {
  const tableStyles = useReportTableStyles();
  return (
    <ReportTableScroll>
      <table
        aria-label={label}
        style={tableStyles.table({
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: typography.fontSize.sm,
          fontFamily: typography.fontFamily.primary,
        })}
      >
        {children}
      </table>
    </ReportTableScroll>
  );
}

/** One group of a grouped table: a row with its name and the value columns' headings, then its rows. */
export function GroupedTableGroup({
  label,
  columns,
  isFirst,
  children,
}: {
  label: string;
  columns: GroupedTableColumn[];
  /** Whether it is the table's first group, which has no space above it. */
  isFirst: boolean;
  children: ReactNode;
}) {
  const tableStyles = useReportTableStyles();
  const headCell = { ...groupHeadCell, paddingTop: isFirst ? 0 : spacing.xl };
  return (
    <tbody>
      <tr style={{ backgroundColor: 'transparent' }}>
        <th
          scope="col"
          className={tableStyles.article ? undefined : GROUP_NAME_CELL}
          style={tableStyles.head({ ...headCell, textAlign: 'left' })}
        >
          {label}
        </th>
        {columns.map(({ heading, wideOnly }, index) => (
          <th
            key={index}
            scope="col"
            className={cn(!tableStyles.article && GROUP_VALUE_CELL, wideOnly && WIDE_ONLY)}
            style={tableStyles.head(headCell)}
          >
            {heading}
          </th>
        ))}
      </tr>
      {children}
    </tbody>
  );
}

/** A row's value in one column of a grouped table. */
export interface GroupedTableValue {
  text: ReactNode;
  /** Its colour, where it isn't the table's. */
  color?: string;
  wideOnly?: boolean;
}

/** A row of a grouped table: its name, then its value in each column. */
export function GroupedTableRow({
  index,
  name,
  values,
  isTotal = false,
}: {
  /** The row's place in its group, counted from 0. */
  index: number;
  name: ReactNode;
  values: GroupedTableValue[];
  /** Whether it is the group's total: bold, under a darker rule. */
  isTotal?: boolean;
}) {
  const tableStyles = useReportTableStyles();
  const fontWeight = isTotal ? typography.fontWeight.semibold : undefined;
  return (
    <tr
      style={{
        ...tableStyles.row(index, {
          backgroundColor: 'transparent',
          borderTop: `1px solid ${isTotal ? colors.border.medium : colors.border.light}`,
        }),
        fontWeight,
      }}
    >
      <th
        scope="row"
        className={tableStyles.article ? undefined : GROUP_NAME_CELL}
        style={{
          ...tableStyles.rowName({ ...groupBodyCell, textAlign: 'left', whiteSpace: 'normal' }),
          fontWeight: fontWeight ?? typography.fontWeight.normal,
        }}
      >
        {name}
      </th>
      {values.map(({ text, color, wideOnly }, valueIndex) => (
        <td
          key={valueIndex}
          className={cn(!tableStyles.article && GROUP_VALUE_CELL, wideOnly && WIDE_ONLY)}
          style={{ ...tableStyles.cell(groupBodyCell), ...(color && { color }) }}
        >
          {text}
        </td>
      ))}
    </tr>
  );
}
