import { render, screen, userEvent, waitFor } from '@test-utils';
import { describe, expect, test } from 'vitest';
import { InfoIconButton } from '@/components/flagship/InfoIconButton';

const EXPLANATION = 'Optional settings for how the model simulates the reform.';

function renderInfoIconButton() {
  render(<InfoIconButton explanation={EXPLANATION} />);
  return screen.getByRole('button', { name: EXPLANATION });
}

describe('InfoIconButton', () => {
  test('given a tap on a phone then its explanation shows, and a second tap hides it (review round 5)', async () => {
    // Given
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

  test('given the pointer moves from the icon onto its tip then the tip stays open until the pointer leaves it (review round 6)', async () => {
    // Given
    const user = userEvent.setup();
    const info = renderInfoIconButton();
    await user.hover(info);
    const tip = await screen.findByRole('tooltip');

    // When
    await user.unhover(info);
    await user.hover(tip);
    await new Promise((resolve) => setTimeout(resolve, 300));

    // Then
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    // When
    await user.unhover(tip);

    // Then
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  });

  test('given a click while the pointer rests on it then the tip stays after the pointer leaves, and a second click hides it', async () => {
    // Given
    const user = userEvent.setup();
    const info = renderInfoIconButton();
    await user.hover(info);

    // When
    await user.click(info);
    await user.unhover(info);
    await new Promise((resolve) => setTimeout(resolve, 300));

    // Then
    expect(screen.getByRole('tooltip')).toHaveTextContent(EXPLANATION);

    // When
    await user.click(info);

    // Then
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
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
