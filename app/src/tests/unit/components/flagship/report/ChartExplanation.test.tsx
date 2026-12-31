import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ChartExplanation from '@/components/flagship/report/ChartExplanation';
import { Text } from '@/components/ui';

describe('ChartExplanation', () => {
  test("given a compact chart's note is open then it looks like the app's menus and pop-ups, with no arrow", async () => {
    // Given
    const user = userEvent.setup();
    render(<ChartExplanation compact>Who gains and who loses.</ChartExplanation>);

    // When
    await user.hover(screen.getByRole('button', { name: 'About this chart' }));

    // Then
    await screen.findByRole('tooltip');
    const note = document.querySelector('[data-slot="tooltip-content"]')!;
    expect(note).toHaveTextContent('Who gains and who loses.');
    expect(note).toHaveClass(
      'tw:bg-popover',
      'tw:text-popover-foreground',
      'tw:border',
      'tw:shadow-md'
    );
    expect(note.querySelector('svg')).toBeNull();
  });

  test("given a note with a colour and a size of its own then the box's are used, so it can be read", async () => {
    // Given
    const user = userEvent.setup();
    render(
      <ChartExplanation compact>
        <Text size="sm" c="dimmed">
          Who gains and who loses.
        </Text>
      </ChartExplanation>
    );

    // When
    await user.hover(screen.getByRole('button', { name: 'About this chart' }));

    // Then
    await screen.findByRole('tooltip');
    expect(document.querySelector('[data-slot="tooltip-content"]')).toHaveClass(
      'tw:[&_*]:text-inherit!',
      'tw:[&_*]:text-xs!'
    );
  });
});
