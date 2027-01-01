import { focusManager } from '@tanstack/react-query';
import { act } from '@test-utils';
import { vi } from 'vitest';

/** Long enough after a read for a query of 30 seconds' freshness to be stale. */
export const A_MINUTE_LATER_MS = 60_000;

/**
 * The reader leaves the browser tab and comes back `laterMs` from now, as
 * react-query sees it; any read that sends is given a moment to go out.
 * The clock and the window's focus are put back afterwards.
 */
export async function returnToWindowLater(laterMs: number) {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + laterMs);
  try {
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  } finally {
    clock.mockRestore();
    focusManager.setFocused(undefined);
  }
}
