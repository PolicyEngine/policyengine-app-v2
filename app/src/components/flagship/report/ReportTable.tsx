import { useContext, type CSSProperties, type ReactNode } from 'react';
import { articleTableStyles, TableScroll } from '@/components/article/ArticleMarkdown';
import { blogSpacing } from '@/components/article/articleStyles';
import { useDisplayCategory } from '@/components/article/useDisplayCategory';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { spacing, typography } from '@/designTokens';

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
