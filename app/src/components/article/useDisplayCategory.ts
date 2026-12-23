'use client';

import { useContext, useEffect, useState } from 'react';
import { ColumnWidthContext } from '@/contexts/ColumnWidthContext';
import { blogBreakpoints } from './articleStyles';

export type DisplayCategory = 'mobile' | 'tablet' | 'desktop';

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
 * Returns the current display category: the column's width's, inside an
 * `ArticleColumn` that has been laid out (ColumnWidthContext), and otherwise
 * the viewport width's. Defaults to "desktop" during SSR to avoid layout shift.
 */
export function useDisplayCategory(): DisplayCategory {
  const columnWidth = useContext(ColumnWidthContext);
  const isMobile = useMediaQueryAfterMount(`(max-width: ${blogBreakpoints.mobile}px)`);
  const isTablet = useMediaQueryAfterMount(`(max-width: ${blogBreakpoints.tablet}px)`);

  if (columnWidth !== null) {
    return displayCategoryForWidth(columnWidth);
  }

  if (isMobile) {
    return 'mobile';
  }
  if (isTablet) {
    return 'tablet';
  }
  return 'desktop';
}
