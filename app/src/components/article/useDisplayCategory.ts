'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { blogBreakpoints } from './articleStyles';

export type DisplayCategory = 'mobile' | 'tablet' | 'desktop';

/**
 * The layout an article takes from the width of the column it is drawn in,
 * where that column is narrower than the window, as the publish page's preview
 * is beside the page's settings. Null where the window's width decides, as on
 * every other page. `ArticleColumn` provides it.
 */
export const ColumnDisplayCategoryContext = createContext<DisplayCategory | null>(null);

/** The layout an article takes in a window, or a column, this many pixels wide. */
export function displayCategoryForWidth(width: number): DisplayCategory {
  if (width <= blogBreakpoints.mobile) {
    return 'mobile';
  }
  if (width <= blogBreakpoints.tablet) {
    return 'tablet';
  }
  return 'desktop';
}

/**
 * Whether a CSS media query matches. It starts as "doesn't match", on the
 * server and in the browser's first render, so that a page drawn on the server
 * gives the same HTML in both. `hooks/useMediaQuery` reads the window at once
 * instead, which only pages drawn in the browser can do.
 */
function useMediaQueryAfterMount(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const mediaQueryList = window.matchMedia(query);
    setMatches(mediaQueryList.matches);

    const handler = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };

    mediaQueryList.addEventListener('change', handler);
    return () => {
      mediaQueryList.removeEventListener('change', handler);
    };
  }, [query]);

  return matches;
}

/**
 * Returns the current display category: the column's, inside an
 * `ArticleColumn` that has been laid out, and otherwise the viewport width's.
 * Defaults to "desktop" during SSR to avoid layout shift.
 */
export function useDisplayCategory(): DisplayCategory {
  const columnCategory = useContext(ColumnDisplayCategoryContext);
  const isMobile = useMediaQueryAfterMount(`(max-width: ${blogBreakpoints.mobile}px)`);
  const isTablet = useMediaQueryAfterMount(`(max-width: ${blogBreakpoints.tablet}px)`);

  if (columnCategory) {
    return columnCategory;
  }

  if (isMobile) {
    return 'mobile';
  }
  if (isTablet) {
    return 'tablet';
  }
  return 'desktop';
}
