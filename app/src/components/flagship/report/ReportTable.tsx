import { Children, createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { articleTableStyles, TableScroll } from '@/components/article/ArticleMarkdown';
import { blogSpacing } from '@/components/article/articleStyles';
import { useDisplayCategory } from '@/components/article/useDisplayCategory';
import { BOX_FRAME, BOX_INSET } from '@/components/flagship/boxFrame';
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
/** The end of a long heading, on a line of its own below the small breakpoint. */
export const NARROW_NEXT_LINE = 'tw:block tw:sm:inline tw:@max-[48rem]/article:block';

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

/**
 * A group's name, such as a person's: larger than its rows and not grey
 * (Anthony's visual review, 2026-12-28: "increase the size of each person
 * and don't make them faded gray"), at the top of the group's box.
 */
const groupNameCell: CSSProperties = {
  paddingTop: BOX_INSET,
  paddingBottom: spacing.xs,
  textAlign: 'left',
  verticalAlign: 'baseline',
  fontSize: typography.fontSize.base,
  fontWeight: typography.fontWeight.semibold,
  color: colors.text.primary,
  whiteSpace: 'normal',
};

/**
 * A value column's heading beside the group's name, such as the year over
 * a household's inputs: in the name's style (Anthony, 2026-12-29: "Make
 * the year the same style as, e.g., "Your second dependent"").
 */
const groupHeadCell: CSSProperties = {
  ...groupNameCell,
  textAlign: 'right',
  whiteSpace: 'nowrap',
};

const groupBodyCell: CSSProperties = {
  paddingTop: spacing.sm,
  paddingBottom: spacing.sm,
  textAlign: 'right',
  verticalAlign: 'top',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
};

/** A value column's gap from the column before. */
const GROUP_VALUE_CELL = 'tw:pl-4 tw:md:pl-8 tw:pr-0';

/**
 * Each group's box: the frame a saved reform's page's box has, one box per
 * group. Its cells, not its rows, are white, so the space between two boxes
 * shows the page or card behind the table.
 */
const GROUP_BOX_BORDER = BOX_FRAME.border;
const GROUP_BOX_RADIUS = BOX_FRAME.borderRadius;
const GROUP_BOX_FILL = BOX_FRAME.background;
/** The space inside a group's box, between its frame and its name and values. */
const GROUP_BOX_INSET = BOX_INSET;
/** How much further right a group's rows start than its name: "like 8px to the right". */
const GROUP_ROW_INDENT = spacing.sm;
/** The space between two groups' boxes. */
const GROUP_GAP = spacing.lg;

/** Where a cell sits in its group's box: which sides and corners it draws. */
interface GroupBoxPlace {
  firstColumn: boolean;
  lastColumn: boolean;
  firstRow: boolean;
  lastRow: boolean;
}

/**
 * A cell's part of its group's box. One table keeps every group's columns
 * over each other, and a table's groups can't be boxes themselves, so each
 * cell fills its part of the box and draws the box's sides it is on, with
 * the box's corners rounded.
 */
function groupBoxEdges({ firstColumn, lastColumn, firstRow, lastRow }: GroupBoxPlace) {
  return {
    backgroundColor: GROUP_BOX_FILL,
    ...(firstRow && { borderTop: GROUP_BOX_BORDER }),
    ...(lastRow && { borderBottom: GROUP_BOX_BORDER, paddingBottom: GROUP_BOX_INSET }),
    ...(firstColumn && { borderLeft: GROUP_BOX_BORDER }),
    ...(lastColumn && { borderRight: GROUP_BOX_BORDER, paddingRight: GROUP_BOX_INSET }),
    ...(firstRow && firstColumn && { borderTopLeftRadius: GROUP_BOX_RADIUS }),
    ...(firstRow && lastColumn && { borderTopRightRadius: GROUP_BOX_RADIUS }),
    ...(lastRow && firstColumn && { borderBottomLeftRadius: GROUP_BOX_RADIUS }),
    ...(lastRow && lastColumn && { borderBottomRightRadius: GROUP_BOX_RADIUS }),
  } satisfies CSSProperties;
}

/** How many rows a group has, for its last row, which closes the box. */
const GroupedTableGroupContext = createContext({ rowCount: 0 });

/** A value column of a grouped table. */
export interface GroupedTableColumn {
  heading: ReactNode;
  /** Shows only on a wide page: on a phone the row's name says its value (NARROW_ONLY). */
  wideOnly?: boolean;
}

/**
 * A report's table whose rows come in groups, as "What changes" and
 * "Household inputs" have them: one table, so that every value column
 * stands over the same column in each of its groups. On app v3's own pages
 * each group is a rounded box of its own (Anthony, 2026-12-28: "Put them into
 * rounded-off boxes, one per person"); a published report's page draws a
 * research post's table.
 */
export function GroupedTable({ label, children }: { label: string; children: ReactNode }) {
  const tableStyles = useReportTableStyles();
  return (
    <ReportTableScroll>
      <table
        aria-label={label}
        style={tableStyles.table({
          width: '100%',
          // Rounded corners need cells with borders of their own.
          borderCollapse: 'separate',
          borderSpacing: 0,
          fontSize: typography.fontSize.sm,
          fontFamily: typography.fontFamily.primary,
        })}
      >
        {children}
      </table>
    </ReportTableScroll>
  );
}

/**
 * One group of a grouped table: a row with its name and the value columns'
 * headings, then its rows, in a box of their own.
 */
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
  const rowCount = Children.count(children);
  const place = { firstRow: true, lastRow: rowCount === 0 };
  return (
    <tbody>
      {!isFirst && !tableStyles.article && (
        // The space between this box and the one above: a table's groups have no margins.
        <tr aria-hidden="true" style={{ backgroundColor: 'transparent' }}>
          <td colSpan={columns.length + 1} style={{ height: GROUP_GAP, padding: 0 }} />
        </tr>
      )}
      <tr style={{ backgroundColor: 'transparent' }}>
        <th
          scope="col"
          style={tableStyles.head({
            ...groupNameCell,
            paddingLeft: GROUP_BOX_INSET,
            ...groupBoxEdges({ ...place, firstColumn: true, lastColumn: columns.length === 0 }),
          })}
        >
          {label}
        </th>
        {columns.map(({ heading, wideOnly }, index) => (
          <th
            key={index}
            scope="col"
            className={cn(!tableStyles.article && GROUP_VALUE_CELL, wideOnly && WIDE_ONLY)}
            style={tableStyles.head({
              ...groupHeadCell,
              ...groupBoxEdges({
                ...place,
                firstColumn: false,
                lastColumn: index === columns.length - 1,
              }),
            })}
          >
            {heading}
          </th>
        ))}
      </tr>
      <GroupedTableGroupContext.Provider value={{ rowCount }}>
        {children}
      </GroupedTableGroupContext.Provider>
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
  /** Whether it is the group's total: bold, under a darker rule, the one rule between a group's rows. */
  isTotal?: boolean;
}) {
  const tableStyles = useReportTableStyles();
  const { rowCount } = useContext(GroupedTableGroupContext);
  const fontWeight = isTotal ? typography.fontWeight.semibold : undefined;
  // No line between a group's rows (Anthony, 2026-12-28), but a total keeps its rule.
  const totalRule = isTotal ? { borderTop: `1px solid ${colors.border.medium}` } : {};
  const place = { firstRow: false, lastRow: index === rowCount - 1 };
  return (
    <tr style={{ ...tableStyles.row(index, { backgroundColor: 'transparent' }), fontWeight }}>
      <th
        scope="row"
        style={{
          ...tableStyles.rowName({
            ...groupBodyCell,
            textAlign: 'left',
            whiteSpace: 'normal',
            paddingLeft: `${parseFloat(GROUP_BOX_INSET) + parseFloat(GROUP_ROW_INDENT)}px`,
            ...totalRule,
            ...groupBoxEdges({ ...place, firstColumn: true, lastColumn: values.length === 0 }),
          }),
          fontWeight: fontWeight ?? typography.fontWeight.normal,
        }}
      >
        {name}
      </th>
      {values.map(({ text, color, wideOnly }, valueIndex) => (
        <td
          key={valueIndex}
          className={cn(!tableStyles.article && GROUP_VALUE_CELL, wideOnly && WIDE_ONLY)}
          style={{
            ...tableStyles.cell({
              ...groupBodyCell,
              ...totalRule,
              ...groupBoxEdges({
                ...place,
                firstColumn: false,
                lastColumn: valueIndex === values.length - 1,
              }),
            }),
            ...(color && { color }),
          }}
        >
          {text}
        </td>
      ))}
    </tr>
  );
}
