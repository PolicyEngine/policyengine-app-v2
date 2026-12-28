import { render, screen } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReformRunBox from '@/components/flagship/ReformRunBox';

describe('ReformRunBox', () => {
  test('given a report being created then its button says so, in the words of every such button', () => {
    // When
    render(<ReformRunBox countryId="us" initialYear={2026} disabled running onRun={vi.fn()} />);

    // Then
    expect(screen.getByRole('button', { name: 'Creating new report…' })).toBeDisabled();
  });
});
