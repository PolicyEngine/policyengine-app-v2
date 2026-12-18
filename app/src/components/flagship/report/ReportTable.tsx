import { useContext, type CSSProperties, type ReactNode } from 'react';
import { articleTableStyles, TableScroll } from '@/components/article/ArticleMarkdown';
import { useDisplayCategory } from '@/components/article/useDisplayCategory';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { typography } from '@/designTokens';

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

export function useReportTableStyles(): ReportTableStyles {
  const { look } = useContext(ReportLookContext);
  const mobile = useDisplayCategory() === 'mobile';
  if (look === 'app') {
    return APP_STYLES;
  }
  return {
    article: true,
    table: () => ({ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }),
    head: () => articleTableStyles.head({ mobile }),
    cell: () => articleTableStyles.cell({ mobile, firstColumn: false }),
    rowName: () => ({
      ...articleTableStyles.cell({ mobile, firstColumn: true }),
      fontWeight: typography.fontWeight.normal,
    }),
    // A post counts its rows from the head.
    row: (index) => articleTableStyles.row(index + 1),
  };
}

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
    <TableScroll>{children}</TableScroll>
  ) : (
    <div className={className} style={style}>
      {children}
    </div>
  );
}
