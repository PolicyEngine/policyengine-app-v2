'use client';

import { createContext, useContext } from 'react';
import { MOBILE_BREAKPOINT_QUERY } from '@/hooks/useChartDimensions';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { PHONE_QUERY } from '@/libs/flagship/viewport';

/**
 * The width in pixels of the column a page is drawn in, scrollbar included,
 * where the column can be narrower than the window: the publish page's
 * preview, beside its settings (ArticleColumn measures it). Null everywhere
 * else, and before the browser has laid the column out, where the window's
 * width decides. A page's layouts that change by width in script read it
 * through `useLayoutWidthAtMost`; those that change in CSS follow the column
 * through classes such as `tw:@max-[48rem]/article:flex-col` beside their
 * window's `tw:max-sm:flex-col`.
 */
export const ColumnWidthContext = createContext<number | null>(null);

/**
 * Whether the page is drawn at most `maxWidth` pixels wide: its column, where
 * ArticleColumn has measured one, otherwise the window, by `windowQuery`, a
 * media query for the same width.
 */
export function useLayoutWidthAtMost(maxWidth: number, windowQuery: string): boolean {
  const columnWidth = useContext(ColumnWidthContext);
  const windowMatches = useMediaQuery(windowQuery);
  return columnWidth === null ? windowMatches : columnWidth <= maxWidth;
}

/** The widest window PHONE_QUERY matches, in pixels. */
const PHONE_WIDTH = 767;
/** The widest window MOBILE_BREAKPOINT_QUERY (48em) matches, in pixels. */
const MOBILE_CHART_WIDTH = 768;

/** Whether the page takes a phone's layout: where the `tw:max-sm:` classes apply, 767 px and narrower. */
export function usePhoneLayout(): boolean {
  return useLayoutWidthAtMost(PHONE_WIDTH, PHONE_QUERY);
}

/** Whether a chart takes its phone layout: 768 px and narrower, as MOBILE_BREAKPOINT_QUERY. */
export function useMobileChartLayout(): boolean {
  return useLayoutWidthAtMost(MOBILE_CHART_WIDTH, MOBILE_BREAKPOINT_QUERY);
}
