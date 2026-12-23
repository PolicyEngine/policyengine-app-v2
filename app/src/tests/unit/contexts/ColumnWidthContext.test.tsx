import type { ReactNode } from 'react';
import { renderHook } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ColumnWidthContext } from '@/components/article/columnWidth';
import { useMobileChartLayout, usePhoneLayout } from '@/contexts/ColumnWidthContext';
import { columnOfWidth } from '@/tests/fixtures/components/article/columnWidthMocks';
import { mockScreenWidth, SCREEN_WIDTHS } from '@/tests/fixtures/hooks/useMediaQueryMocks';

/** Draws a hook's component in a column this wide, as the publish page's preview does. */
function inColumn(columnWidth: number) {
  return function ColumnOfWidth({ children }: { children: ReactNode }) {
    return (
      <ColumnWidthContext.Provider value={columnOfWidth(columnWidth)}>
        {children}
      </ColumnWidthContext.Provider>
    );
  };
}

describe('the layouts that change by the width a page is drawn at', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test.each([
    ['a phone', SCREEN_WIDTHS.PHONE, true],
    ['a desktop', SCREEN_WIDTHS.DESKTOP, false],
  ])(
    'given no column and a window as wide as %s then the window decides',
    (_device, windowWidth, expectedPhone) => {
      mockScreenWidth(windowWidth);

      expect(renderHook(() => usePhoneLayout()).result.current).toBe(expectedPhone);
      expect(renderHook(() => useMobileChartLayout()).result.current).toBe(expectedPhone);
    }
  );

  test("given a column as narrow as a phone's in a desktop window, as in the publish page's preview, then the column decides", () => {
    mockScreenWidth(SCREEN_WIDTHS.DESKTOP);

    const wrapper = inColumn(516);

    expect(renderHook(() => usePhoneLayout(), { wrapper }).result.current).toBe(true);
    expect(renderHook(() => useMobileChartLayout(), { wrapper }).result.current).toBe(true);
  });

  test.each([
    [767, true, true],
    [768, false, true],
    [769, false, false],
  ])(
    "given a column %i px wide then the phone layout (767 px and narrower) applies: %s, and the charts' phone layout (768 px and narrower): %s, as by their window queries",
    (columnWidth, expectedPhone, expectedMobileChart) => {
      mockScreenWidth(SCREEN_WIDTHS.DESKTOP);

      const wrapper = inColumn(columnWidth);

      expect(renderHook(() => usePhoneLayout(), { wrapper }).result.current).toBe(expectedPhone);
      expect(renderHook(() => useMobileChartLayout(), { wrapper }).result.current).toBe(
        expectedMobileChart
      );
    }
  );
});
