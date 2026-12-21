import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ValueInput from '@/components/flagship/reform/ValueInput';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  catalogVariablesEnvelope,
  failOnceThenAnswerVariables,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';

/** App v3 on API v2's routes, as production runs it: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** Two variables that API v2's variables answer labels "SNAP" and "SSI". */
const PROGRAMS = ['snap', 'ssi'];

const PROGRAMS_PARAMETER = {
  parameter: 'gov.example.programs',
  label: 'Programs',
  type: 'parameter',
  unit: null,
  values: { '2020-01-01': PROGRAMS },
} as unknown as ParameterMetadata;

let answerVariables: () => Response | Promise<Response>;

function renderChecklist(onChange: (value: unknown) => void = vi.fn()) {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <ValueInput
        param={PROGRAMS_PARAMETER}
        value={PROGRAMS}
        baseline={PROGRAMS}
        onChange={onChange}
      />
    </QueryClientProvider>
  );
}

describe('ValueInput for a list of names with v3 on the v2 routes', () => {
  beforeEach(async () => {
    answerVariables = () => jsonResponse(catalogVariablesEnvelope());
    stubPublicApiFetch({ [VARIABLES_PATH]: () => answerVariables() });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given the variables still loading then the checklist waits, showing no codes', () => {
    // Given
    answerVariables = () => new Promise<Response>(() => {});

    // When
    renderChecklist();

    // Then
    expect(screen.getByRole('status', { name: 'Loading variable names' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/snap|ssi/)).not.toBeInTheDocument();
  });

  test('given the variables arrive then each option reads by label and can be removed', async () => {
    // Given
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderChecklist(onChange);

    // When
    await user.click(await screen.findByRole('checkbox', { name: 'SNAP' }));

    // Then
    expect(onChange).toHaveBeenLastCalledWith(['ssi']);
    expect(screen.getByRole('checkbox', { name: 'SSI' })).toBeChecked();
    expect(screen.queryByText(/snap|ssi/)).not.toBeInTheDocument();
  });

  test('given the variables fail then the checklist says so and try again brings the options', async () => {
    // Given
    const user = userEvent.setup();
    answerVariables = failOnceThenAnswerVariables();
    renderChecklist();

    // When
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    // Then
    expect(await screen.findByRole('checkbox', { name: 'SNAP' })).toBeChecked();
  });
});
