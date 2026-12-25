import { render, screen, userEvent } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import VariableInfoTip from '@/components/household/VariableInfoTip';
import {
  HOVER_CLOSE_DELAY_MS,
  passTime,
  pointerFocusIsNotVisible,
  restartClock,
  setupUserOnStoppedClock,
  stopClock,
} from '@/tests/fixtures/hooks/infoTipOpenStateMocks';

const DESCRIPTION = 'Wages and salaries, including tips and commissions.';

describe('VariableInfoTip', () => {
  test('given no period and no description then no tip shows', () => {
    render(<VariableInfoTip label="Employment income" description="  " />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('given a period then it leads, before the description', async () => {
    const user = userEvent.setup();
    render(
      <VariableInfoTip label="Employment income" period="Per year" description={DESCRIPTION} />
    );

    await user.click(screen.getByRole('button', { name: 'About Employment income' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent(`Per year${DESCRIPTION}`);
  });

  test('given a period and no description then the period shows alone', async () => {
    const user = userEvent.setup();
    render(<VariableInfoTip label="Payroll tax" period="Per year" />);

    await user.click(screen.getByRole('button', { name: 'About Payroll tax' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent(/^Per year$/);
  });

  test('given a click then the description shows, and a second click hides it', async () => {
    const user = userEvent.setup();
    render(<VariableInfoTip label="Employment income" description={DESCRIPTION} />);
    const tip = screen.getByRole('button', { name: 'About Employment income' });

    await user.click(tip);
    expect(screen.getByRole('tooltip')).toHaveTextContent(DESCRIPTION);
    expect(tip).toHaveAttribute('aria-expanded', 'true');

    await user.click(tip);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  test('given the keyboard then Enter shows the description and Escape hides it', async () => {
    const user = userEvent.setup();
    render(<VariableInfoTip label="Employment income" description={DESCRIPTION} />);

    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('tooltip')).toHaveTextContent(DESCRIPTION);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About Employment income' })).toHaveFocus();
  });

  describe('with the mouse given a moment to reach the tip', () => {
    beforeEach(stopClock);
    afterEach(restartClock);

    const tip = () => screen.queryByRole('tooltip');
    const renderTip = () => {
      render(
        <>
          <VariableInfoTip label="Employment income" description={DESCRIPTION} />
          <button type="button">Next control</button>
        </>
      );
      return screen.getByRole('button', { name: 'About Employment income' });
    };

    test('given the mouse over it then the description shows, and leaving hides it after a moment', async () => {
      // Given
      const user = setupUserOnStoppedClock();
      const icon = renderTip();

      // When
      await user.hover(icon);

      // Then
      expect(tip()).toHaveTextContent(DESCRIPTION);

      // When
      await user.unhover(icon);
      passTime(HOVER_CLOSE_DELAY_MS - 50);

      // Then
      expect(tip()).toBeInTheDocument();

      // When
      passTime(50);

      // Then
      expect(tip()).not.toBeInTheDocument();
    });

    test('given the pointer moves from the icon onto its tip then the tip stays open until the pointer leaves it', async () => {
      // Given
      const user = setupUserOnStoppedClock();
      const icon = renderTip();
      await user.hover(icon);

      // When
      await user.unhover(icon);
      passTime(HOVER_CLOSE_DELAY_MS - 50);

      // Then
      expect(tip()).toBeInTheDocument();

      // When
      await user.hover(tip()!);
      passTime(HOVER_CLOSE_DELAY_MS * 3);

      // Then
      expect(tip()).toHaveTextContent(DESCRIPTION);

      // When
      await user.unhover(tip()!);
      passTime(HOVER_CLOSE_DELAY_MS);

      // Then
      expect(tip()).not.toBeInTheDocument();
    });

    test('given keyboard focus then the mouse passing over and leaving leaves it open', async () => {
      // Given
      const user = setupUserOnStoppedClock();
      const icon = renderTip();
      await user.tab();
      expect(icon).toHaveFocus();

      // When
      await user.hover(icon);
      await user.unhover(icon);
      passTime(HOVER_CLOSE_DELAY_MS * 3);

      // Then
      expect(tip()).toHaveTextContent(DESCRIPTION);

      // When
      await user.tab();

      // Then
      expect(screen.getByRole('button', { name: 'Next control' })).toHaveFocus();
      expect(tip()).not.toBeInTheDocument();
    });

    test('given a click while the pointer rests on it then the tip stays after the pointer leaves', async () => {
      // Given
      pointerFocusIsNotVisible();
      const user = setupUserOnStoppedClock();
      const icon = renderTip();
      await user.hover(icon);

      // When
      await user.click(icon);
      await user.unhover(icon);
      passTime(HOVER_CLOSE_DELAY_MS * 3);

      // Then
      expect(tip()).toHaveTextContent(DESCRIPTION);

      // When
      await user.click(icon);

      // Then
      expect(tip()).not.toBeInTheDocument();
    });
  });
});
