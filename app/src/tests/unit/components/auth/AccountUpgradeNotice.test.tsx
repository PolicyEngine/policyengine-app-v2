import { act, render, screen } from '@test-utils';
import { afterEach, describe, expect, test } from 'vitest';
import AccountUpgradeNotice from '@/components/auth/AccountUpgradeNotice';
import { dismissAccountUpgradeNotice } from '@/libs/auth/accountUpgrade';
import { runMergedAccountUpgrade } from '@/tests/fixtures/libs/auth/accountUpgradeMocks';

afterEach(() => {
  act(() => dismissAccountUpgradeNotice());
});

describe('AccountUpgradeNotice', () => {
  test('given the notice then its Dismiss button leaves its colour to a class, so its hover colour shows', async () => {
    // Given
    render(<AccountUpgradeNotice />);

    // When
    await act(() => runMergedAccountUpgrade());

    // Then: an inline colour would override the ghost button's hover colour
    const dismiss = screen.getByRole('button', { name: 'Dismiss' });
    expect(dismiss).toHaveClass('tw:text-gray-400', 'tw:hover:text-accent-foreground');
    expect(dismiss.style.color).toBe('');
  });
});
