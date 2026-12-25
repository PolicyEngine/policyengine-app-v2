import { afterEach, describe, expect, test, vi } from 'vitest';
import { isExploreEnabled, setExploreEnabled } from '@/libs/featureFlags';

describe('isExploreEnabled', () => {
  afterEach(() => {
    setExploreEnabled(false);
    vi.unstubAllEnvs();
  });

  test('given no flag then Explore is off', () => {
    expect(isExploreEnabled('us')).toBe(false);
  });

  test('given the build flag then Explore is on for the US only', () => {
    vi.stubEnv('NEXT_PUBLIC_EXPLORE', 'true');

    expect(isExploreEnabled('us')).toBe(true);
    expect(isExploreEnabled('uk')).toBe(false);
  });

  test('given a deployment that allows the override then localStorage turns it on', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_EXPLORE_OVERRIDE', 'allow');
    setExploreEnabled(true);

    expect(isExploreEnabled('us')).toBe(true);
  });

  test('given a deployment that does not allow the override then localStorage cannot turn it on', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('NODE_ENV', 'production');
    setExploreEnabled(true);

    expect(isExploreEnabled('us')).toBe(false);
  });
});
