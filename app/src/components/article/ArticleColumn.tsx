'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ColumnWidthContext, createColumnWidthStore, type ColumnWidthReader } from './columnWidth';

/** A reader of the store that is a new object, so that providing it draws its readers again. */
function readerOf({ getWidth, subscribe }: ColumnWidthReader): ColumnWidthReader {
  return { getWidth, subscribe };
}

/**
 * Draws a page in the layout its own column's width calls for, instead of the
 * window's: the layout a reader sees in a window as wide as the column. The
 * publish page's preview uses it, since the page's settings may take part of
 * the window beside it.
 *
 * Put it around the box the page scrolls in, so that its width counts that
 * box's scrollbar, as a window's width counts the window's. Script reads the
 * width through ColumnWidthContext; CSS through the container named `article`,
 * with classes such as `tw:@max-[48rem]/article:flex-col`. Until the browser
 * has laid the column out, it has no width and the window's width decides.
 */
export function ArticleColumn({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const column = useRef<HTMLDivElement>(null);
  const [widthStore] = useState(createColumnWidthStore);
  const [columnReader, setColumnReader] = useState(() => readerOf(widthStore));

  useLayoutEffect(() => {
    const element = column.current;
    if (!element) {
      return undefined;
    }
    const readColumnWidth = () => {
      const { width } = element.getBoundingClientRect();
      widthStore.setWidth(width > 0 ? width : null);
    };
    // The first width is read here, before the browser paints, and the context
    // is given a new reader of it, so that what was drawn before the column had
    // a width (in the window's layout) is drawn again before the first paint.
    // Later widths reach only the components whose answer changes.
    readColumnWidth();
    setColumnReader(readerOf(widthStore));
    const observer = new ResizeObserver(readColumnWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, [widthStore]);

  return (
    <div
      ref={column}
      className={className ? `tw:@container/article ${className}` : 'tw:@container/article'}
    >
      <ColumnWidthContext.Provider value={columnReader}>{children}</ColumnWidthContext.Provider>
    </div>
  );
}
