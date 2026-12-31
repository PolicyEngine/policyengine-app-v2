import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import TrackerHomeButton from '@/components/flagship/TrackerHomeButton';
import { TRACKER_HOME } from '@/tests/fixtures/libs/flagship/billTrackerMocks';

/** Whether the tracker's pages load (BILL_TRACKER_LIVE); each test starts with them up. */
const tracker = vi.hoisted(() => ({ live: true }));

vi.mock('@/libs/flagship/billTracker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/billTracker')>()),
  get BILL_TRACKER_LIVE() {
    return tracker.live;
  },
}));

describe('TrackerHomeButton', () => {
  afterEach(() => {
    tracker.live = true;
  });

  test('given the home button then it links to the tracker home in a new tab', () => {
    render(<TrackerHomeButton />);

    const link = screen.getByRole('link', { name: 'Bill tracker' });
    expect(link).toHaveAttribute('href', TRACKER_HOME);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  test('given the tracker is down then there is no button', () => {
    tracker.live = false;

    render(<TrackerHomeButton />);

    expect(screen.queryByRole('link', { name: 'Bill tracker' })).not.toBeInTheDocument();
  });
});
