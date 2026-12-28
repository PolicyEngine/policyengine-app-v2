import { IconUsers } from '@tabler/icons-react';
import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReportSectionCard from '@/components/flagship/report/ReportSectionCard';

describe('ReportSectionCard', () => {
  test('given a card then the whole card is one button named by what it opens', async () => {
    // Given
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <ReportSectionCard
        title="Household impact"
        icon={IconUsers}
        action="Explore net income"
        onOpen={onOpen}
      >
        <span>$1,000</span>
      </ReportSectionCard>
    );
    const card = screen.getByRole('button', { name: 'Explore net income' });
    expect(card).toHaveTextContent('Household impact$1,000Explore net income →');
    // Its name replaces its text for a screen reader, so its figures describe it.
    expect(card).toHaveAccessibleDescription('$1,000');

    // When
    await user.click(screen.getByText('$1,000'));

    // Then
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
