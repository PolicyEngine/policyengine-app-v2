import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import CustomDatesEditor from '@/components/flagship/reform/CustomDatesEditor';

/** The editor with no values to set: only its two date pickers matter here. */
function renderEditor(countryId: 'us' | 'uk') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <CustomDatesEditor
        members={[]}
        parameters={{}}
        defaultStart="2026-01-01"
        minDate="2020-01-01"
        maxDate="2035-12-31"
        valueOn={() => 0}
        baselineOn={() => 0}
        effectiveOn={() => ({})}
        group={null}
        onAdd={vi.fn()}
        focusedPath=""
        onFocus={vi.fn()}
      />
    </QueryClientProvider>,
    countryId
  );
}

describe('CustomDatesEditor', () => {
  test.each([
    ['us', ['Jan 1, 2026', 'Jul 1, 2026', 'Jan 1, 2027']],
    ['uk', ['1 Jan 2026', '1 Jul 2026', '1 Jan 2027']],
  ] as const)(
    'given the %s then the start date shortcuts are written as the country writes dates',
    async (countryId, expected) => {
      // Given
      const user = userEvent.setup();
      renderEditor(countryId);

      // When
      await user.click(screen.getByRole('button', { name: /^From:/ }));

      // Then
      for (const label of expected) {
        expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
      }
    }
  );
});
