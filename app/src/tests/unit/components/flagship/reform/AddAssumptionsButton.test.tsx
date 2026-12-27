import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import AddAssumptionsButton from '@/components/flagship/reform/AddAssumptionsButton';
import { colors, typography } from '@/designTokens';

const EXPLANATION =
  'Optional settings for how the model simulates the reform, such as how much people change their work hours in response to it.';
const addButton = () => screen.getByRole('button', { name: 'Add model assumptions' });

describe('AddAssumptionsButton', () => {
  test.each([
    ["beside Build's pickers", {}],
    ["filling the report panel's row", { fillsRow: true }],
  ])(
    'given the button %s then it is the same grey box, 44px high, with the same grey words and plus sign at every width',
    (_place, props) => {
      // When
      render(<AddAssumptionsButton onClick={vi.fn()} {...props} />);

      // Then
      const add = addButton();
      expect(add).toHaveTextContent(/^Add model assumptions$/);
      expect(add).toHaveStyle({
        color: colors.text.secondary,
        fontWeight: String(typography.fontWeight.medium),
      });
      expect(add.querySelector('.tabler-icon-plus')).toBeInTheDocument();
      expect(add.className).not.toMatch(/sm:/);
      const box = add.parentElement!;
      expect(box).toHaveAttribute('data-variant', 'secondary');
      expect(box).toHaveClass('tw:bg-secondary', 'tw:h-11');
      expect(box.className).not.toMatch(/sm:/);
    }
  );

  test("given half a phone's row then the words wrap in the button's middle, with the plus sign after the last one (visual review)", () => {
    // When
    render(<AddAssumptionsButton onClick={vi.fn()} />);

    // Then: the plus sign is part of the centred text, not a column beside it
    expect(addButton()).toHaveClass('tw:text-center');
    expect(addButton()).not.toHaveClass('tw:flex');
    // Browsers can break a line between a no-break space and a drawing, so
    // the last word and the plus sign share a piece that never wraps.
    const lastWord = screen.getByText('assumptions');
    expect(lastWord).toHaveClass('tw:whitespace-nowrap');
    expect(lastWord.lastElementChild).toHaveClass('tabler-icon-plus', 'tw:inline');
  });

  test('given its row to fill then the box is as wide as the row', () => {
    // When
    render(<AddAssumptionsButton onClick={vi.fn()} fillsRow />);

    // Then
    expect(addButton().parentElement).toHaveClass('tw:w-full');
  });

  test('given a screen from 768px then an information icon after the plus sign says what model assumptions are, and a phone has none', async () => {
    // Given
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<AddAssumptionsButton onClick={onClick} />);

    // Then
    const information = screen.getByRole('button', { name: EXPLANATION });
    expect(addButton().parentElement).toContainElement(information);
    expect(information.parentElement).toHaveClass('tw:hidden', 'tw:sm:flex');

    // When
    await user.hover(information);

    // Then
    expect(await screen.findByRole('tooltip')).toHaveTextContent(EXPLANATION);
    expect(onClick).not.toHaveBeenCalled();
  });

  test('given a click then its caller adds them, unless it is off', async () => {
    // Given
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<AddAssumptionsButton onClick={onClick} />);

    // When
    await user.click(addButton());

    // Then
    expect(onClick).toHaveBeenCalledTimes(1);

    // When
    rerender(<AddAssumptionsButton onClick={onClick} disabled />);
    await user.click(addButton());

    // Then
    expect(addButton()).toBeDisabled();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
