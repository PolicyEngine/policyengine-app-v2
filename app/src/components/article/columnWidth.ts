'use client';

import { createContext, useContext, useSyncExternalStore } from 'react';

/**
 * Reads the width in pixels of the column a page is drawn in, scrollbar
 * included, where the column can be narrower than the window: the publish
 * page's preview, beside its settings. The width is null until the browser has
 * laid the column out.
 */
export interface ColumnWidthReader {
  getWidth: () => number | null;
  /** Calls `onWidthChange` each time the width changes, until the function it returns is called. */
  subscribe: (onWidthChange: () => void) => () => void;
}

/** A column's width, which ArticleColumn sets each time the browser lays the column out. */
export interface ColumnWidthStore extends ColumnWidthReader {
  setWidth: (width: number | null) => void;
}

export function createColumnWidthStore(): ColumnWidthStore {
  let width: number | null = null;
  const listeners = new Set<() => void>();
  return {
    getWidth: () => width,
    subscribe: (onWidthChange) => {
      listeners.add(onWidthChange);
      return () => {
        listeners.delete(onWidthChange);
      };
    },
    setWidth: (nextWidth) => {
      if (nextWidth === width) {
        return;
      }
      width = nextWidth;
      listeners.forEach((onWidthChange) => onWidthChange());
    },
  };
}

/**
 * The column a page is drawn in, where ArticleColumn provides one. Null
 * everywhere else, where the window's width decides. It holds a reader rather
 * than the width, so that resizing the column draws again only the components
 * whose answer about the width changes (useColumnWidthReading), not every one
 * that reads it on every pixel.
 *
 * This folder is compiled by the website too, so this file imports only React.
 */
export const ColumnWidthContext = createContext<ColumnWidthReader | null>(null);

function subscribeToNoColumn(): () => void {
  return () => {};
}

/**
 * What `read` answers for the column's width: null outside a column and until
 * the browser has laid it out. The component draws again only when the answer
 * changes, so `read` answers with a string, number or boolean, compared by
 * value.
 */
export function useColumnWidthReading<Reading extends string | number | boolean>(
  read: (width: number) => Reading
): Reading | null {
  const reader = useContext(ColumnWidthContext);
  return useSyncExternalStore(
    reader?.subscribe ?? subscribeToNoColumn,
    () => {
      const width = reader?.getWidth() ?? null;
      return width === null ? null : read(width);
    },
    // A page drawn on the server has no column.
    () => null
  );
}
