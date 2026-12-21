import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ListChangeText, { ListText } from '@/components/flagship/ListChangeText';
import { FOREVER } from '@/constants';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { VARIABLES_PATH } from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** App v3 on API v2's routes, as production runs it: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const NAMES_FAILED = 'Could not load the variable names';

const renderList = (rest?: 'button' | 'text') =>
  render(
    <QueryClientProvider client={testQueryClient()}>
      <ListText path="gov.example.programs" list={['snap', 'ssi']} rest={rest} />
    </QueryClientProvider>
  );

describe('ListText with v3 on the v2 routes, when the variables fail', () => {
  beforeEach(async () => {
    stubPublicApiFetch({
      [VARIABLES_PATH]: () => jsonResponse({ status: 'error', message: 'Unavailable' }, 500),
    });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given a list inside a button then it says the names failed, with no button of its own', async () => {
    renderList('text');

    expect(await screen.findByText(NAMES_FAILED)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/snap|ssi/)).not.toBeInTheDocument();
  });

  test('given a list elsewhere then it offers to try again', async () => {
    renderList();

    expect(await screen.findByText(NAMES_FAILED)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  test.each([
    [false, 1],
    [true, 0],
  ])(
    "given a list's change, inside a button: %s, then it offers to try again only outside one",
    async (inButton, buttons) => {
      render(
        <QueryClientProvider client={testQueryClient()}>
          <ListChangeText
            inButton={inButton}
            lists={[
              {
                path: 'gov.example.programs',
                intervals: [{ startDate: '2026-01-01', endDate: FOREVER, value: ['snap'] }],
                baselineValue: ['snap', 'ssi'],
              },
            ]}
          />
        </QueryClientProvider>
      );

      expect(await screen.findByText(NAMES_FAILED)).toBeInTheDocument();
      expect(screen.queryAllByRole('button', { name: 'Try again' })).toHaveLength(buttons);
    }
  );
});
