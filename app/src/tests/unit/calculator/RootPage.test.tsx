import { render, renderWithCountry, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import CountrySelector from '@/components/homeHeader/CountrySelector';
import { geolocationService } from '@/routing/geolocation/GeolocationService';
import RootPage from '../../../../../calculator-app/src/app/page';

const router = { replace: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/routing/geolocation/GeolocationService', () => ({
  geolocationService: { detectCountry: vi.fn(async () => 'uk') },
}));

function cacheUS(timestamp = Date.now()) {
  localStorage.setItem('detectedCountry', JSON.stringify({ country: 'us', timestamp }));
}

describe('calculator root redirect', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    localStorage.clear();
  });

  test('selecting UK overrides cached US detection on the next root visit', async () => {
    cacheUS();
    const user = userEvent.setup();
    const page = renderWithCountry(<CountrySelector />, 'us', '/us/build');
    await user.click(screen.getByRole('button', { name: /country selector/i }));
    await user.click(screen.getByText('United Kingdom'));
    page.unmount();

    render(<RootPage />);

    expect(router.replace).toHaveBeenCalledWith('/uk');
    expect(geolocationService.detectCountry).not.toHaveBeenCalled();
  });

  test('an explicit choice outlasts expired detection', () => {
    cacheUS(0);
    localStorage.setItem('preferredCountry', 'uk');
    render(<RootPage />);

    expect(router.replace).toHaveBeenCalledWith('/uk');
    expect(geolocationService.detectCountry).not.toHaveBeenCalled();
  });

  test('an unsupported preference falls back to fresh cached detection', () => {
    cacheUS();
    localStorage.setItem('preferredCountry', 'unknown');
    render(<RootPage />);

    expect(router.replace).toHaveBeenCalledWith('/us');
  });

  test('expired detection without a preference triggers a fresh lookup', async () => {
    cacheUS(0);
    render(<RootPage />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/uk'));
  });

  test('blocked storage still routes to the detected country', async () => {
    const blocked = () => {
      throw new Error('Storage blocked');
    };
    vi.spyOn(localStorage, 'getItem').mockImplementation(blocked);
    vi.spyOn(localStorage, 'setItem').mockImplementation(blocked);
    render(<RootPage />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/uk'));
  });
});
