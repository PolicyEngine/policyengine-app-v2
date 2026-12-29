'use client';

import { useColumnWidthReading } from '@/components/article/columnWidth';
import { MOBILE_BREAKPOINT_QUERY } from '@/hooks/useChartDimensions';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { PHONE_QUERY } from '@/libs/flagship/viewport';

/*
 * The app's layouts that change by width in script read the width of the
 * column a page is drawn in through these hooks, where the column can be
 * narrower than the window: the publish page's preview, beside its settings.
 * The column and its context are in `components/article/columnWidth`, which the
 * website compiles too. Layouts that change in CSS follow the column through
 * classes such as `tw:@max-[48rem]/article:flex-col` beside their window's
 * `tw:max-sm:flex-col`.
 */

/**
 * Whether the page is drawn at most `maxWidth` pixels wide: its column, where
 * ArticleColumn has measured one, otherwise the window, by `windowQuery`, a
 * media query for the same width. A component that calls it draws again only
 * when the answer changes.
 */
export function useLayoutWidthAtMost(maxWidth: number, windowQuery: string): boolean {
  const columnIsAtMost = useColumnWidthReading((columnWidth) => columnWidth <= maxWidth);
  const windowMatches = useMediaQuery(windowQuery);
  return columnIsAtMost ?? windowMatches;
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
