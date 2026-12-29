import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { InfoIconButton } from '@/components/flagship/InfoIconButton';
import {
  HOVER_CLOSE_DELAY_MS,
  passTime,
  pointerFocusIsNotVisible,
  restartClock,
  setupUserOnStoppedClock,
  stopClock,
} from '@/tests/fixtures/hooks/infoTipOpenStateMocks';

/** White, with a grey border and a shadow. */
const POP_UP_LOOK = ['tw:bg-popover', 'tw:text-popover-foreground', 'tw:border', 'tw:shadow-md'];
const EXPLANATION = 'Optional settings for how the model simulates the reform.';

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

  test("given its explanation is open then it looks like the app's menus and pop-ups, with no arrow", async () => {
    // Given
    const user = userEvent.setup();

    // When
    await user.hover(renderInfoIconButton());

    // Then
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveClass(...POP_UP_LOOK);
    expect(tip.querySelector('svg')).toBeNull();
  });

  test('given a click on the text of an open tip then the focus stays on the icon (review round 13)', async () => {
    // Given
    const user = userEvent.setup();
    const info = renderInfoIconButton();
    await user.click(info);

    // When
    await user.click(await screen.findByText(EXPLANATION));

    // Then
    expect(info).toHaveFocus();

    // When
    await user.keyboard('{Escape}');

    // Then
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
    expect(info).toHaveFocus();
  });

  describe('with the mouse given a moment to reach the tip', () => {
    beforeEach(stopClock);
    afterEach(restartClock);

    const tip = () => screen.queryByRole('tooltip');

    test('given the pointer moves from the icon onto its tip then the tip stays open until the pointer leaves it (review rounds 6 and 8)', async () => {
      // Given
      const user = setupUserOnStoppedClock();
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
      const user = setupUserOnStoppedClock();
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
      const user = setupUserOnStoppedClock();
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
      const user = setupUserOnStoppedClock();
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
      const user = setupUserOnStoppedClock();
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
