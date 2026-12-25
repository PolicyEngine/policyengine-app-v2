import { useState } from 'react';
import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test } from 'vitest';
import PolicyDatePicker from '@/components/flagship/reform/PolicyDatePicker';
import { FOREVER } from '@/constants';

function Harness({ initial = '2026-01-01' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <PolicyDatePicker
      label="From"
      value={value}
      onChange={setValue}
      minDate="2022-01-01"
      maxDate="2035-12-31"
      rangeStart={value === FOREVER ? '2026-01-01' : value}
      rangeEnd="2026-12-31"
      presets={[
        { label: 'Jul 1, 2026', value: '2026-07-01' },
        { label: 'No end date', value: FOREVER },
      ]}
    />
  );
}

describe('PolicyDatePicker', () => {
  test('given the year menu then a date years away is two picks, not a walk by month', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'From: Jan 1, 2026' }));
    await user.selectOptions(screen.getByLabelText('Year'), '2030');
    await user.selectOptions(screen.getByLabelText('Month'), '9');
    await user.click(screen.getByRole('button', { name: 'October 1, 2030' }));

    expect(screen.getByRole('button', { name: 'From: Oct 1, 2030' })).toBeInTheDocument();
  });

  test('given the UK then dates read day first', async () => {
    const user = userEvent.setup();
    render(<Harness />, 'uk');

    await user.click(screen.getByRole('button', { name: 'From: 1 Jan 2026' }));
    await user.selectOptions(screen.getByLabelText('Month'), '3');
    await user.click(screen.getByRole('button', { name: '6 April 2026' }));

    expect(screen.getByRole('button', { name: 'From: 6 Apr 2026' })).toBeInTheDocument();
  });

  test('given the US then weeks start on Sunday', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'From: Jan 1, 2026' }));

    expect(screen.getAllByText(/^(Su|Mo|Tu|We|Th|Fr|Sa)$/).map((cell) => cell.textContent)).toEqual(
      ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
    );
    // January 2026 opens on a Thursday: the grid starts on the Sunday before.
    expect(screen.getByRole('button', { name: 'December 28, 2025' })).toBeInTheDocument();
  });

  test('given the UK then weeks start on Monday', async () => {
    const user = userEvent.setup();
    render(<Harness />, 'uk');

    await user.click(screen.getByRole('button', { name: 'From: 1 Jan 2026' }));

    expect(screen.getAllByText(/^(Su|Mo|Tu|We|Th|Fr|Sa)$/).map((cell) => cell.textContent)).toEqual(
      ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
    );
    expect(screen.getByRole('button', { name: '29 December 2025' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '28 December 2025' })).not.toBeInTheDocument();
  });

  test('given the UK and a month that opens on a Monday then no earlier week shows', async () => {
    const user = userEvent.setup();
    render(<Harness />, 'uk');

    await user.click(screen.getByRole('button', { name: 'From: 1 Jan 2026' }));
    // June 2026 opens on a Monday.
    await user.selectOptions(screen.getByLabelText('Month'), '5');

    expect(screen.getByRole('button', { name: '1 June 2026' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '31 May 2026' })).not.toBeInTheDocument();
  });

  test('given a phone or the report panel then the date box gives its room to the date', () => {
    // Given / When
    render(<Harness initial="2026-09-30" />);

    // Then: "Sep 30, 2026" needs all but 52px of a 142px box
    const box = screen.getByRole('button', { name: 'From: Sep 30, 2026' });
    expect(box).toHaveClass('tw:@max-[480px]:gap-1', 'tw:@max-[480px]:px-1.5');
  });

  test('given a preset then it is chosen in one click', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'From: Jan 1, 2026' }));
    await user.click(screen.getByRole('button', { name: 'No end date' }));

    expect(screen.getByRole('button', { name: 'From: No end date' })).toBeInTheDocument();
  });

  test('given dates outside the model years then they cannot be picked', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'From: Jan 1, 2026' }));
    await user.selectOptions(screen.getByLabelText('Year'), '2022');
    await user.selectOptions(screen.getByLabelText('Month'), '0');

    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'December 31, 2021' })).toBeDisabled();
  });

  test('given the calendar then its month buttons and unselected days have their resting background as a class, and only those that can be picked light up under the pointer (review round 9)', async () => {
    // Given
    const user = userEvent.setup();
    render(<Harness />);

    // When
    await user.click(screen.getByRole('button', { name: 'From: Jan 1, 2026' }));

    // Then: an inline background would override the hover class
    for (const month of ['Previous month', 'Next month']) {
      const monthButton = screen.getByRole('button', { name: month });
      expect(monthButton).toHaveClass('tw:bg-transparent', 'tw:enabled:hover:bg-gray-100');
      expect(monthButton.style.background).toBe('');
    }
    const unselectedDay = screen.getByRole('button', { name: 'January 2, 2026' });
    expect(unselectedDay).toHaveClass('tw:bg-transparent', 'tw:enabled:hover:bg-primary-100');
    expect(unselectedDay.style.background).toBe('');
  });

  test('given the date box and its preset chips then their border colours are classes, so their hover border shows (review round 9)', async () => {
    // Given
    const user = userEvent.setup();
    render(<Harness />);
    const dateBox = screen.getByRole('button', { name: 'From: Jan 1, 2026' });

    // Then: an inline border colour would override the hover class
    expect(dateBox).toHaveClass('tw:border-border-light', 'tw:hover:border-primary-500');
    expect(dateBox.style.borderColor).toBe('');

    // When
    await user.click(dateBox);

    // Then
    expect(dateBox).toHaveClass('tw:border-primary-500');
    const preset = screen.getByRole('button', { name: 'Jul 1, 2026' });
    expect(preset).toHaveClass('tw:border-border-light', 'tw:hover:border-primary-500');
    expect(preset.style.borderColor).toBe('');
  });

  test("given the month and year menus then each has a downward arrow drawn like the month arrows beside them, in place of the browser's own, with the words' left padding as the browser's menu had it and as much room right of the arrow (visual review)", async () => {
    // Given
    const user = userEvent.setup();
    render(<Harness />);

    // When
    await user.click(screen.getByRole('button', { name: 'From: Jan 1, 2026' }));

    // Then
    const sideArrow = screen.getByRole('button', { name: 'Next month' }).querySelector('svg')!;
    for (const name of ['Month', 'Year']) {
      const menu = screen.getByLabelText(name);
      expect(menu).toHaveStyle({ appearance: 'none' });
      const arrow = menu.parentElement!.querySelector('svg.tabler-icon-chevron-down');
      expect(arrow).not.toBeNull();
      expect(arrow).toHaveAttribute('aria-hidden', 'true');
      expect(arrow).toHaveAttribute('width', sideArrow.getAttribute('width'));
      expect(arrow).toHaveAttribute('stroke-width', sideArrow.getAttribute('stroke-width'));
      // The month arrows take their colour from their buttons.
      expect((arrow as SVGElement).style.color).toBe(sideArrow.parentElement!.style.color);
      expect((arrow as SVGElement).style.color).not.toBe('');
      // The words keep the 8px the browser's own menu gave them: its 4px
      // padding and the browser's 4px. The arrow's ink, 3px inside its box,
      // sits about as far from the right end: its box 6px in.
      expect(menu.style.paddingLeft).toBe('8px');
      expect((arrow as SVGElement).style.right).toBe('6px');
    }
  });
});
