import { IconUsers } from '@tabler/icons-react';
import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test } from 'vitest';
import PickerButton from '@/components/flagship/reform/PickerButton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui';

describe('PickerButton', () => {
  test('given a picker then its button is named by its label and choice, and pressing it opens the picker', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverTrigger asChild>
          <PickerButton
            icon={<IconUsers size={16} />}
            label="Population"
            choice="Nationwide"
            open={false}
          />
        </PopoverTrigger>
        <PopoverContent aria-label="Populations">California</PopoverContent>
      </Popover>
    );
    const button = screen.getByRole('button', { name: 'Population: Nationwide' });

    // When
    await user.click(button);

    // Then
    expect(await screen.findByRole('dialog', { name: 'Populations' })).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  test('given a choice longer than the button then it goes onto more lines and the button grows (review round 6)', () => {
    // Given / When
    render(
      <PickerButton
        icon={<IconUsers size={16} />}
        label="Population"
        choice="Birmingham Edgbaston (constituency)"
        open={false}
      />
    );

    // Then
    const button = screen.getByRole('button', {
      name: 'Population: Birmingham Edgbaston (constituency)',
    });
    expect(button).toHaveClass('tw:self-stretch');
    expect(button).not.toHaveClass('tw:h-11');
    expect(button).not.toHaveClass('tw:whitespace-nowrap');
    expect(button).toHaveStyle({ minHeight: '44px', maxWidth: '100%' });
    const choice = screen.getByText('Birmingham Edgbaston (constituency)');
    expect(choice).not.toHaveClass('tw:truncate');
    expect(choice).toHaveClass('tw:text-ellipsis');
    expect(button.lastElementChild).toHaveStyle({ flexShrink: '0' });
  });

  test('given a widest size for the choice then it stays on one line and is shortened', () => {
    // Given / When
    render(
      <PickerButton
        icon={<IconUsers size={16} />}
        label="Compared with"
        choice="A reform with a very long name"
        choiceMaxWidth={200}
        open={false}
      />
    );

    // Then
    const choice = screen.getByText('A reform with a very long name');
    expect(choice).toHaveClass('tw:truncate');
    expect(choice).toHaveStyle({ maxWidth: '200px' });
  });

  test('given a phone then the button has less space inside, so half a row holds its words', () => {
    // Given / When
    render(<PickerButton icon={<IconUsers size={16} />} label="Year" choice="2026" open={false} />);

    // Then
    expect(screen.getByRole('button', { name: 'Year: 2026' })).toHaveClass(
      'tw:gap-xs',
      'tw:max-sm:px-sm'
    );
  });
});
