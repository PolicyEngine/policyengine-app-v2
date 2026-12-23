'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ColumnWidthContext } from '@/contexts/ColumnWidthContext';
import { cn } from '@/lib/utils';

/**
 * Draws a page in the layout its own column's width calls for, instead of the
 * window's: the layout a reader sees in a window as wide as the column. The
 * publish page's preview uses it, since the page's settings may take part of
 * the window beside it.
 *
 * Put it around the box the page scrolls in, so that its width counts that
 * box's scrollbar, as a window's width counts the window's. Script reads the width through
 * ColumnWidthContext; CSS through the container named `article`, with classes
 * such as `tw:@max-[48rem]/article:flex-col`. Until the browser has laid the
 * column out, it has no width and the window's width decides.
 */
export function ArticleColumn({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const column = useRef<HTMLDivElement>(null);
  const [columnWidth, setColumnWidth] = useState<number | null>(null);

  // Measured before the browser paints, so the page never shows the window's layout first.
  useLayoutEffect(() => {
    const element = column.current;
    if (!element) {
      return undefined;
    }
    const readColumnWidth = () => {
      const { width } = element.getBoundingClientRect();
      setColumnWidth(width > 0 ? width : null);
    };
    readColumnWidth();
    const observer = new ResizeObserver(readColumnWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={column} className={cn('tw:@container/article', className)}>
      <ColumnWidthContext.Provider value={columnWidth}>{children}</ColumnWidthContext.Provider>
    </div>
  );
}
