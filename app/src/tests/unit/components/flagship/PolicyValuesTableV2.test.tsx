import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import PolicyValuesTable, { provisionsColumn } from '@/components/flagship/PolicyValuesTable';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  catalogVariablesEnvelope,
  failOnceThenAnswerVariables,
  LIST_PROVISION,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

let answerVariables: () => Response | Promise<Response>;

/** The table of a reform that adds a variable to a list, as a report or the Reforms page draws it. */
function renderListChange() {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <PolicyValuesTable
        columns={[provisionsColumn([LIST_PROVISION], 'After')]}
        recorded={[LIST_PROVISION]}
      />
    </QueryClientProvider>
  );
}

describe('PolicyValuesTable with v3 on the v2 routes', () => {
  beforeEach(async () => {
    answerVariables = () => jsonResponse(catalogVariablesEnvelope());
    stubPublicApiFetch({ [VARIABLES_PATH]: () => answerVariables() });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given the variables still loading then a list of variables waits for their names', () => {
    // Given
    answerVariables = () => new Promise<Response>(() => {});

    // When
    renderListChange();

    // Then
    expect(
      screen.getAllByRole('status', { name: 'Loading variable names' }).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/ssi/)).not.toBeInTheDocument();
  });

  test('given the variables arrive then a list of variables names them by label', async () => {
    // When
    renderListChange();

    // Then
    expect((await screen.findAllByText(/SSI/)).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('status', { name: 'Loading variable names' })
    ).not.toBeInTheDocument();
  });

  test('given the variables fail then a list of variables says so and try again asks again', async () => {
    // Given
    const user = userEvent.setup();
    answerVariables = failOnceThenAnswerVariables();
    renderListChange();
    const [retry] = await screen.findAllByRole('button', { name: 'Try again' });
    expect(screen.getAllByText('Could not load the variable names').length).toBeGreaterThan(0);

    // When
    await user.click(retry);

    // Then
    expect((await screen.findAllByText(/SSI/)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Could not load the variable names')).not.toBeInTheDocument();
  });
});
