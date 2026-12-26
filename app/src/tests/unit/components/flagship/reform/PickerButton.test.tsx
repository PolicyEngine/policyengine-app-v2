import { IconUsers } from '@tabler/icons-react';
import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import PickerButton from '@/components/flagship/reform/PickerButton';

describe('PickerButton', () => {
  test('given a label and a choice then the button is named by both, and pressing it opens the picker', async () => {
    // Given
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <PickerButton
        icon={<IconUsers size={16} />}
        label="Population"
        choice="Nationwide"
        open={false}
        onClick={onClick}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    // Then
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('given words longer than the button then they are shortened and the arrow keeps its size (review round 4)', () => {
    // Given / When
    render(
      <PickerButton
        icon={<IconUsers size={16} />}
        label="Population"
        choice="District of Columbia"
        open={false}
      />
    );

    // Then
    const button = screen.getByRole('button', { name: 'Population: District of Columbia' });
    expect(button).toHaveStyle({ maxWidth: '100%' });
    expect(screen.getByText('District of Columbia')).toHaveClass('tw:truncate');
    expect(screen.getByText('Population')).toHaveClass('tw:truncate');
    expect(button.lastElementChild).toHaveStyle({ flexShrink: '0' });
  });

  test('given a phone narrower than 384px then the button has less space inside, so half a row holds its words', () => {
    // Given / When
    render(<PickerButton icon={<IconUsers size={16} />} label="Year" choice="2026" open={false} />);

    // Then
    expect(screen.getByRole('button', { name: 'Year: 2026' })).toHaveClass(
      'tw:gap-xs',
      'tw:max-[24rem]:px-sm'
    );
  });
});
