import { act, userEvent } from '@test-utils';
import { onTestFinished, vi } from 'vitest';

/** How long an (i) tip stays after the mouse leaves its icon or the tip (the hook's own). */
export const HOVER_CLOSE_DELAY_MS = 150;

/**
 * A click or a tap focuses the button without matching `:focus-visible` in a
 * browser, though jsdom matches it on every focus: so a test of a click or a
 * tap tests the click, not keyboard focus. Only this spy is put back after
 * the test: restoring every mock would also reset the setup's matchMedia.
 */
export function pointerFocusIsNotVisible() {
  const matches = Element.prototype.matches;
  const focusVisibleSpy = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
    this: Element,
    selector: string
  ) {
    return selector === ':focus-visible' ? false : matches.call(this, selector);
  });
  onTestFinished(() => focusVisibleSpy.mockRestore());
}

/** From here the clock moves only when a test moves it, so a slow machine can't close a tip early. */
export function stopClock() {
  vi.useFakeTimers();
  // Testing Library's async wrapper waits on a 0ms timer, which it moves past only
  // with Jest's fake timers: it finds them through a global `jest`.
  vi.stubGlobal('jest', {
    advanceTimersByTime: (milliseconds: number) => vi.advanceTimersByTime(milliseconds),
  });
}

export function restartClock() {
  vi.unstubAllGlobals();
  vi.useRealTimers();
}

/** A user whose own waits move the stopped clock. */
export const setupUserOnStoppedClock = () =>
  userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

export const passTime = (milliseconds: number) =>
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
