import { preload } from 'react-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import BuildRoute from '../../../../../calculator-app/src/app/[countryId]/(workspace)/build/page';
import HouseholdsRoute from '../../../../../calculator-app/src/app/[countryId]/(workspace)/households/page';
import ReformsRoute from '../../../../../calculator-app/src/app/[countryId]/(workspace)/reforms/page';
import { readRunningPolicyengineVersion } from '../../../../../calculator-app/src/app/api/runningPolicyengineVersion';

const RUNNING_VERSION = '6.25.3';

vi.mock('react-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-dom')>()),
  preload: vi.fn(),
}));

vi.mock('../../../../../calculator-app/src/app/api/runningPolicyengineVersion', () => ({
  readRunningPolicyengineVersion: vi.fn(),
}));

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

describe('the search file preload of the workspace pages', () => {
  beforeEach(() => {
    vi.mocked(preload).mockClear();
    vi.mocked(readRunningPolicyengineVersion).mockReset();
  });

  test.each(ROUTES)(
    'given the server read the running version then %s preloads the search file at it',
    async (_page, route) => {
      // Given
      vi.mocked(readRunningPolicyengineVersion).mockResolvedValue(RUNNING_VERSION);

      // When
      await renderRoute(route, 'us');

      // Then
      expect(readRunningPolicyengineVersion).toHaveBeenCalledWith('us');
      expect(preload).toHaveBeenCalledTimes(1);
      expect(preload).toHaveBeenCalledWith(
        `/api/policyengine/v2/parameters/search-file?country_id=us&policyengine_version=${RUNNING_VERSION}&format=2`,
        { as: 'fetch', crossOrigin: 'anonymous' }
      );
    }
  );

  test('given the UK then Build preloads the UK search file', async () => {
    // Given
    vi.mocked(readRunningPolicyengineVersion).mockResolvedValue(RUNNING_VERSION);

    // When
    await renderRoute(BuildRoute, 'uk');

    // Then
    expect(preload).toHaveBeenCalledWith(
      `/api/policyengine/v2/parameters/search-file?country_id=uk&policyengine_version=${RUNNING_VERSION}&format=2`,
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

  test('given a first path segment that is not a country then Build reads nothing', async () => {
    // When
    await renderRoute(BuildRoute, 'llms.txt');

    // Then
    expect(readRunningPolicyengineVersion).not.toHaveBeenCalled();
    expect(preload).not.toHaveBeenCalled();
  });
});
