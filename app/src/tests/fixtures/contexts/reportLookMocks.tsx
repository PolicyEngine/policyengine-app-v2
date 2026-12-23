import type { ReactNode } from 'react';
import { expect } from 'vitest';
import { articleTableStyles } from '@/components/article/ArticleMarkdown';
import { ReportLookContext } from '@/contexts/ReportLookContext';

/** The browser's reading of a colour, such as "rgb(49, 151, 149)" for a hexadecimal one. */
function readColor(color: string): string {
  const element = document.createElement('div');
  element.style.backgroundColor = color;
  return element.style.backgroundColor;
}

/** What a published report's page sets around one of its cards. */
export function InArticle({ caption, children }: { caption?: ReactNode; children: ReactNode }) {
  return (
    <ReportLookContext.Provider value={{ look: 'article', caption }}>
      {children}
    </ReportLookContext.Provider>
  );
}

const POST_HEAD_COLOR = articleTableStyles.head({ mobile: false }).backgroundColor!;

/** The table has the posts' head colour and their stripes, and scrolls as theirs do. */
export function expectPostTable(table: HTMLElement) {
  const [headRow, ...bodyRows] = [...table.querySelectorAll('tr')];
  headRow.querySelectorAll('th').forEach((head) => {
    expect(head.style.backgroundColor).toBe(readColor(POST_HEAD_COLOR));
  });
  expect(bodyRows.length).toBeGreaterThan(0);
  bodyRows.forEach((row, index) => {
    expect(row.style.backgroundColor).toBe(
      readColor(articleTableStyles.row(index + 1).backgroundColor!)
    );
  });
  expect(table.closest('[data-table-scroll]')).toBeInTheDocument();
}

/** The table has none of the posts' styles. */
export function expectAppTable(table: HTMLElement) {
  table.querySelectorAll('th').forEach((head) => {
    expect(head.style.backgroundColor).not.toBe(readColor(POST_HEAD_COLOR));
  });
  expect(table.closest('[data-table-scroll]')).not.toBeInTheDocument();
}
