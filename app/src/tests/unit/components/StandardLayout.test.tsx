import { renderWithCountry, screen, userEvent } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import StandardLayout from '@/components/StandardLayout';

function renderLayout(countryId: 'us' | 'uk' = 'us') {
  return renderWithCountry(
    <StandardLayout>Page content</StandardLayout>,
    countryId,
    `/${countryId}/build`
  );
}

describe('StandardLayout', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test.each(['us', 'uk'] as const)(
    'given a page in %s then the app v3 top bar holds the navigation',
    (countryId) => {
      // When
      renderLayout(countryId);

      // Then
      expect(screen.getByRole('banner')).toContainElement(
        screen.getByRole('button', { name: 'Build' })
      );
      expect(screen.getByRole('button', { name: 'Reforms' })).toBeInTheDocument();
      expect(screen.getByRole('main')).toHaveTextContent('Page content');
    }
  );

  test('given a build that still sets the old hosting settings to switch app v3 off then app v3 shows', () => {
    // Given: the values that brought back app v2 before E3 · 2
    vi.stubEnv('NEXT_PUBLIC_FLAGSHIP_SHELL', 'false');
    vi.stubEnv('VITE_FLAGSHIP_SHELL', 'false');
    vi.stubEnv('NEXT_PUBLIC_FLAGSHIP_SHELL_UK', '');
    vi.stubEnv('VITE_FLAGSHIP_SHELL_UK', '');

    // When
    renderLayout('uk');

    // Then
    expect(screen.getByRole('button', { name: 'Build' })).toBeInTheDocument();
    // App v2's sidebar listed Reports, Simulations, Policies and Households.
    expect(screen.queryByText('Simulations')).not.toBeInTheDocument();
  });

  test('given the app v3 shell then navigation sits in a top bar with no drawer to open', () => {
    // When
    renderLayout();

    // Then
    expect(screen.queryByRole('button', { name: /navigation/i })).not.toBeInTheDocument();
  });

  test('given a section in the top bar is clicked then it is marked current', async () => {
    // Given
    const user = userEvent.setup();
    renderLayout();

    // When
    await user.click(screen.getByRole('button', { name: 'Reforms' }));

    // Then
    expect(screen.getByRole('button', { name: 'Reforms' })).toHaveAttribute('aria-current', 'page');
  });
});
