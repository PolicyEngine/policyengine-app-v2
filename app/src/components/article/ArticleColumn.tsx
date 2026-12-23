'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ColumnDisplayCategoryContext,
  displayCategoryForWidth,
  type DisplayCategory,
} from './useDisplayCategory';

/**
 * Draws an article in the layout its own column's width calls for, instead of
 * the window's: the layout a reader sees in a window as wide as the column. The
 * publish page's preview uses it, since the page's settings take part of the
 * window beside it. Until the browser has laid the column out, it has no width
 * and the window's width decides.
 */
export function ArticleColumn({ children }: { children: ReactNode }) {
  const column = useRef<HTMLDivElement>(null);
  const [columnCategory, setColumnCategory] = useState<DisplayCategory | null>(null);

  useEffect(() => {
    const element = column.current;
    if (!element) {
      return undefined;
    }
    const readColumnWidth = () => {
      const { width } = element.getBoundingClientRect();
      setColumnCategory(width > 0 ? displayCategoryForWidth(width) : null);
    };
    readColumnWidth();
    const observer = new ResizeObserver(readColumnWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={column}>
      <ColumnDisplayCategoryContext.Provider value={columnCategory}>
        {children}
      </ColumnDisplayCategoryContext.Provider>
    </div>
  );
}
