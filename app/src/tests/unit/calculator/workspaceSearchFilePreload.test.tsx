import { headers } from 'next/headers';
import { preload } from 'react-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import BuildRoute from '../../../../../calculator-app/src/app/[countryId]/(workspace)/build/page';
import HouseholdsRoute from '../../../../../calculator-app/src/app/[countryId]/(workspace)/households/page';
import ReformsRoute from '../../../../../calculator-app/src/app/[countryId]/(workspace)/reforms/page';
import { readRunningPolicyengineVersion } from '../../../../../calculator-app/src/app/api/runningPolicyengineVersion';

vi.mock('react-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-dom')>()),
  preload: vi.fn(),
}));

vi.mock('../../../../../calculator-app/src/app/api/runningPolicyengineVersion', () => ({
  readRunningPolicyengineVersion: vi.fn(),
}));

vi.mock('next/headers', () => ({ headers: vi.fn() }));

// The pages themselves are not under test: each route only renders one.
vi.mock('@/pages/flagship/Build.page', () => ({ default: () => null }));
vi.mock('@/pages/flagship/Reforms.page', () => ({ default: () => null }));
vi.mock('@/pages/flagship/SavedHouseholds.page', () => ({ default: () => null }));

type WorkspaceRoute = (props: { params: Promise<{ countryId: string }> }) => Promise<unknown>;

const ROUTES: [string, WorkspaceRoute][] = [
  ['Build', BuildRoute],
  ['Reforms', ReformsRoute],
  ['Households', HouseholdsRoute],
];

function renderRoute(route: WorkspaceRoute, countryId: string) {
  return route({ params: Promise.resolve({ countryId }) });
}

/**
 * What `headers()` gives a page for a browser's request for its HTML: a
 * first visit or a reload.
 */
const PAGE_LOAD_HEADERS = {
  accept: 'text/html',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-dest': 'document',
};

/**
 * What `headers()` gives a page for the app's own request when the browser
 * moves to it inside the app, prefetches it or refreshes it: Next.js removes
 * its `rsc` and router headers from `headers()`, and the browser marks the
 * fetch with `Sec-Fetch-Mode: cors`.
 */
const CLIENT_NAVIGATION_HEADERS = {
  accept: '*/*',
  'sec-fetch-mode': 'cors',
  'sec-fetch-dest': 'empty',
};

/** The headers `headers()` gives the page. */
function requestWithHeaders(requestHeaders: Record<string, string>) {
  vi.mocked(headers).mockResolvedValue(
    new Headers(requestHeaders) as Awaited<ReturnType<typeof headers>>
  );
}

describe('the search file preload of the workspace pages', () => {
  beforeEach(() => {
    vi.mocked(preload).mockClear();
    vi.mocked(readRunningPolicyengineVersion).mockReset();
    requestWithHeaders(PAGE_LOAD_HEADERS);
  });

  test.each(ROUTES)(
    'given the server read the running version then %s preloads the search file at it',
    async (_page, route) => {
      // Given
      vi.mocked(readRunningPolicyengineVersion).mockResolvedValue(TEST_POLICYENGINE_VERSION);

      // When
      await renderRoute(route, 'us');

      // Then
      expect(readRunningPolicyengineVersion).toHaveBeenCalledWith('us');
      expect(preload).toHaveBeenCalledTimes(1);
      expect(preload).toHaveBeenCalledWith(
        `/api/policyengine/v2/parameters/search-file?country_id=us&policyengine_version=${TEST_POLICYENGINE_VERSION}&format=2`,
        { as: 'fetch', crossOrigin: 'anonymous' }
      );
    }
  );

  test('given the UK then Build preloads the UK search file', async () => {
    // Given
    vi.mocked(readRunningPolicyengineVersion).mockResolvedValue(TEST_POLICYENGINE_VERSION);

    // When
    await renderRoute(BuildRoute, 'uk');

    // Then
    expect(preload).toHaveBeenCalledWith(
      `/api/policyengine/v2/parameters/search-file?country_id=uk&policyengine_version=${TEST_POLICYENGINE_VERSION}&format=2`,
      { as: 'fetch', crossOrigin: 'anonymous' }
    );
  });

  test.each(ROUTES)(
    'given the server read no version then %s preloads nothing',
    async (_page, route) => {
      // Given
      vi.mocked(readRunningPolicyengineVersion).mockResolvedValue(null);

      // When
      await renderRoute(route, 'us');

      // Then
      expect(preload).not.toHaveBeenCalled();
    }
  );

  test.each(ROUTES)(
    'given a client-side navigation then %s reads no version and preloads nothing',
    async (_page, route) => {
      // Given: Next.js's request for a page the browser moves to inside the
      // app, whose scripts already read the search file at the page's version
      vi.mocked(readRunningPolicyengineVersion).mockResolvedValue(TEST_POLICYENGINE_VERSION);
      requestWithHeaders(CLIENT_NAVIGATION_HEADERS);

      // When
      await renderRoute(route, 'us');

      // Then
      expect(readRunningPolicyengineVersion).not.toHaveBeenCalled();
      expect(preload).not.toHaveBeenCalled();
    }
  );

  test("given the top bar's prefetch of the page then Build reads no version and preloads nothing", async () => {
    // Given: the top bar prefetches each of its pages in full, which runs the
    // page's server component; the browser marks the fetch as it marks a
    // navigation's
    vi.mocked(readRunningPolicyengineVersion).mockResolvedValue(TEST_POLICYENGINE_VERSION);
    requestWithHeaders(CLIENT_NAVIGATION_HEADERS);

    // When
    await renderRoute(BuildRoute, 'us');

    // Then
    expect(readRunningPolicyengineVersion).not.toHaveBeenCalled();
    expect(preload).not.toHaveBeenCalled();
  });

  test('given a request without fetch metadata headers then Build preloads the search file', async () => {
    // Given: a browser or client that sends no Sec-Fetch-Mode header
    vi.mocked(readRunningPolicyengineVersion).mockResolvedValue(TEST_POLICYENGINE_VERSION);
    requestWithHeaders({ accept: '*/*' });

    // When
    await renderRoute(BuildRoute, 'us');

    // Then
    expect(preload).toHaveBeenCalledTimes(1);
  });

  test('given a first path segment that is not a country then Build reads nothing', async () => {
    // When
    await renderRoute(BuildRoute, 'llms.txt');

    // Then
    expect(readRunningPolicyengineVersion).not.toHaveBeenCalled();
    expect(preload).not.toHaveBeenCalled();
  });
});
