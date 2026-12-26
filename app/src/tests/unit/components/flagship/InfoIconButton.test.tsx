import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { InfoIconButton } from '@/components/flagship/InfoIconButton';

const EXPLANATION = 'Optional settings for how the model simulates the reform.';

/** How long the tip stays after the mouse leaves the icon or the tip (the component's own). */
const HOVER_CLOSE_DELAY_MS = 150;

/**
 * A click or a tap focuses the button without matching `:focus-visible` in a
 * browser, though jsdom matches it on every focus: so a test of a click or a
 * tap tests the click, not keyboard focus. Only this spy is put back after
 * the test: restoring every mock would also reset the setup's matchMedia.
 */
function pointerFocusIsNotVisible() {
  const matches = Element.prototype.matches;
  const focusVisibleSpy = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
    this: Element,
    selector: string
  ) {
    return selector === ':focus-visible' ? false : matches.call(this, selector);
  });
  onTestFinished(() => focusVisibleSpy.mockRestore());
}

function renderInfoIconButton() {
  render(
    <>
      <InfoIconButton explanation={EXPLANATION} />
      <button type="button">Next control</button>
    </>
  );
  return screen.getByRole('button', { name: EXPLANATION });
}

describe('InfoIconButton', () => {
  test('given a tap on a phone then its explanation shows, and a second tap hides it (review round 5)', async () => {
    // Given
    pointerFocusIsNotVisible();
    const user = userEvent.setup();
    const info = renderInfoIconButton();

    // When
    await user.pointer({ keys: '[TouchA]', target: info });

    // Then
    expect(await screen.findByRole('tooltip')).toHaveTextContent(EXPLANATION);

    // When
    await user.pointer({ keys: '[TouchA]', target: info });

    // Then
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  });

  test('given the pointer rests on it then its explanation shows, and moving away hides it', async () => {
    // Given
    const user = userEvent.setup();
    const info = renderInfoIconButton();

    // When
    await user.hover(info);

    // Then
    expect(await screen.findByRole('tooltip')).toHaveTextContent(EXPLANATION);

    // When
    await user.unhover(info);

    // Then
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  });

  test('given keyboard focus then its explanation shows', async () => {
    // Given
    const user = userEvent.setup();
    renderInfoIconButton();

    // When
    await user.tab();

    // Then
    expect(await screen.findByRole('tooltip')).toHaveTextContent(EXPLANATION);
  });

  test('given a tip that keyboard focus opened then Escape closes it, with focus kept on the icon (review round 10)', async () => {
    // Given
    const user = userEvent.setup();
    const info = renderInfoIconButton();
    await user.tab();
    await screen.findByRole('tooltip');

    // When
    await user.keyboard('{Escape}');

    // Then
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
    expect(info).toHaveFocus();
    expect(info).toHaveAttribute('aria-expanded', 'false');
  });

  describe('with the mouse given a moment to reach the tip', () => {
    beforeEach(() => {
      // The clock moves only when a test moves it, so a slow machine can't close the tip early.
      vi.useFakeTimers();
      // Testing Library's async wrapper waits on a 0ms timer, which it moves past only
      // with Jest's fake timers: it finds them through a global `jest`.
      vi.stubGlobal('jest', {
        advanceTimersByTime: (milliseconds: number) => vi.advanceTimersByTime(milliseconds),
      });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    const setupUser = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const passTime = (milliseconds: number) =>
      act(() => {
        vi.advanceTimersByTime(milliseconds);
      });
    const tip = () => screen.queryByRole('tooltip');

    test('given the pointer moves from the icon onto its tip then the tip stays open until the pointer leaves it (review rounds 6 and 8)', async () => {
      // Given
      const user = setupUser();
      const info = renderInfoIconButton();
      await user.hover(info);

      // When
      await user.unhover(info);
      passTime(HOVER_CLOSE_DELAY_MS - 50);
      await user.hover(tip()!);
      passTime(HOVER_CLOSE_DELAY_MS * 3);

      // Then
      expect(tip()).toBeInTheDocument();

      // When
      await user.unhover(tip()!);
      passTime(HOVER_CLOSE_DELAY_MS);

      // Then
      expect(tip()).not.toBeInTheDocument();
    });

    test('given the pointer leaves the icon and comes back within the moment then the tip stays open', async () => {
      // Given
      const user = setupUser();
      const info = renderInfoIconButton();
      await user.hover(info);

      // When
      await user.unhover(info);
      passTime(HOVER_CLOSE_DELAY_MS - 50);
      await user.hover(info);
      passTime(HOVER_CLOSE_DELAY_MS * 3);

      // Then
      expect(tip()).toHaveTextContent(EXPLANATION);
    });

    test('given keyboard focus then the mouse passing over the tip leaves it open, and moving focus away closes it (review round 8)', async () => {
      // Given
      const user = setupUser();
      renderInfoIconButton();
      await user.tab();

      // When
      await user.hover(tip()!);
      await user.unhover(tip()!);
      passTime(HOVER_CLOSE_DELAY_MS * 3);

      // Then
      expect(tip()).toHaveTextContent(EXPLANATION);

      // When
      await user.tab();

      // Then
      expect(screen.getByRole('button', { name: 'Next control' })).toHaveFocus();
      expect(tip()).not.toBeInTheDocument();
    });

    test('given keyboard focus arriving while the mouse has just left the icon then the tip stays open (review round 8)', async () => {
      // Given: focus on the control after the icon, then the mouse over the icon and off it
      const user = setupUser();
      const info = renderInfoIconButton();
      act(() => screen.getByRole('button', { name: 'Next control' }).focus());
      await user.hover(info);
      await user.unhover(info);

      // When
      await user.tab({ shift: true });
      passTime(HOVER_CLOSE_DELAY_MS * 3);

      // Then
      expect(info).toHaveFocus();
      expect(tip()).toHaveTextContent(EXPLANATION);
    });

    test('given a click while the pointer rests on it then the tip stays after the pointer leaves, and a second click hides it', async () => {
      // Given
      pointerFocusIsNotVisible();
      const user = setupUser();
      const info = renderInfoIconButton();
      await user.hover(info);

      // When
      await user.click(info);
      await user.unhover(info);
      passTime(HOVER_CLOSE_DELAY_MS * 3);

      // Then
      expect(tip()).toHaveTextContent(EXPLANATION);

      // When
      await user.click(info);

      // Then
      expect(tip()).not.toBeInTheDocument();
    });
  });

  test('given a phone then its tap area is 40px tall and reaches over the 2px gap before the icon and 8px after it, not over the words before (review rounds 5 and 6)', () => {
    // When
    const info = renderInfoIconButton();

    // Then: 2 + 14 + 8 = 24px wide; a popover's anchor gets no 40px from the shell's phone rule
    expect(info).toHaveClass(
      'tw:max-sm:min-h-10',
      'tw:max-sm:-ml-[2px]',
      'tw:max-sm:pl-[2px]',
      'tw:max-sm:-mr-[8px]',
      'tw:max-sm:pr-[8px]'
    );
  });
});
