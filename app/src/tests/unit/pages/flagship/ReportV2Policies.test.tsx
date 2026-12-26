import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { removeReportMeta, saveReportMeta } from '@/libs/flagship/runReport';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  CURRENT_LAW_POLICY_METADATA,
  REFORM_POLICY_METADATA,
  REFORM_WITH_REMOVED_PARAMETER_METADATA,
  SAVED_BASELINE_POLICY_METADATA,
} from '@/tests/fixtures/api/publicApi/v2ReportPolicyMocks';
import {
  BASELINE_SIMULATION_ID,
  EXISTING_REPORT_ID,
  EXISTING_REPORT_METADATA,
  nationwideSimulationMetadata,
  REFORM_SIMULATION_ID,
} from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/**
 * The Report page with the real report hooks: a report opened fresh reads
 * its policies as stored, then loads the parameters they name.
 */

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const POLICIES = new Map(
  [REFORM_POLICY_METADATA, CURRENT_LAW_POLICY_METADATA].map((policy) => [policy.id, policy])
);

/** The policy the report compares with: current law unless a test says otherwise. */
const compared = vi.hoisted(() => ({ policyId: '' }));

vi.mock('@/api/report', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/report')>()),
  fetchReportById: async () => EXISTING_REPORT_METADATA,
}));
vi.mock('@/api/simulation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/simulation')>()),
  fetchSimulationById: async (_country: string, simulationId: string) =>
    simulationId === BASELINE_SIMULATION_ID
      ? nationwideSimulationMetadata(BASELINE_SIMULATION_ID, compared.policyId)
      : nationwideSimulationMetadata(REFORM_SIMULATION_ID, REFORM_POLICY_METADATA.id),
}));
vi.mock('@/api/policy', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/policy')>()),
  fetchPolicyById: async (_country: string, policyId: string) => POLICIES.get(policyId),
}));

vi.mock('@/hooks/useCalculationStatus', () => ({
  useCalculationStatus: () => ({
    status: 'complete',
    isComplete: true,
    isError: false,
    result: createMockSocietyWideOutput(),
  }),
}));
vi.mock('@/hooks/useStartCalculationOnLoad', () => ({
  useStartCalculationOnLoad: () => undefined,
}));
vi.mock('@/hooks/useReportValidationSnapshot', () => ({
  useReportValidationSnapshot: () => undefined,
}));
vi.mock('@/components/flagship/CalibrationMatches', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/CalibrationMatches')>()),
  useCalibrationMatches: () => null,
}));
vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

const PARAMETERS_PATH = '/v2/model-catalog/parameters';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <FlagshipReportPage userReportId={EXISTING_REPORT_ID} />
    </QueryClientProvider>
  );
}

/** This browser's record of the run, which names the saved baseline policy it compared with. */
function saveComparison(label: string) {
  saveReportMeta(EXISTING_REPORT_ID, {
    title: 'Larger deduction',
    sourceNote: '',
    createdAt: '2026-12-01T12:00:00.000Z',
    baseline: { reformId: 'rf-plan-b', policyId: SAVED_BASELINE_POLICY_METADATA.id, label },
  });
}

describe('FlagshipReportPage on the v2 routes, with the real report hooks', () => {
  beforeEach(() => {
    compared.policyId = CURRENT_LAW_POLICY_METADATA.id;
    store.dispatch(clearMetadata());
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    POLICIES.set(REFORM_POLICY_METADATA.id, REFORM_POLICY_METADATA);
    POLICIES.delete(SAVED_BASELINE_POLICY_METADATA.id);
    removeReportMeta(EXISTING_REPORT_ID);
    vi.unstubAllGlobals();
  });

  test("given the reform policy's parameters fail to load then the page says so and try again loads them", async () => {
    // Given
    const user = userEvent.setup();
    let attempts = 0;
    const fetchStub = stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) => {
        attempts += 1;
        return attempts === 1
          ? jsonResponse({ status: 'error', message: 'Unavailable' }, 503)
          : jsonResponse({
              status: 'ok',
              message: null,
              result: catalogParametersResult(url.searchParams.getAll('name')),
            });
      },
    });
    await seedV2ModelCatalog();
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the reform policy');

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() =>
      expect(screen.queryByText('Could not load the reform policy')).not.toBeInTheDocument()
    );
    expect(requestsTo(fetchStub, PARAMETERS_PATH)).toHaveLength(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  /** The page, with a catalog that answers for each parameter it has and lacks the removed one. */
  async function renderPageOnCatalog() {
    stubPublicApiFetch({
      [PARAMETERS_PATH]: (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
    });
    await seedV2ModelCatalog();
    renderPage();
  }

  /** The page for a report whose reform sets a parameter the catalog lacks, as API v1 answers it. */
  async function renderPageWithRemovedParameter(missingParameters: string[] | null) {
    POLICIES.set(REFORM_POLICY_METADATA.id, {
      ...REFORM_WITH_REMOVED_PARAMETER_METADATA,
      missing_parameters: missingParameters,
    });
    await renderPageOnCatalog();
  }

  test('given a reform that sets a removed parameter then its changes show beside the notice', async () => {
    // When
    await renderPageWithRemovedParameter([REMOVED_US_PARAMETER]);

    // Then
    const changes = await screen.findByRole('table', { name: 'Policy changes' });
    expect(within(changes).getByText(REMOVED_US_PARAMETER)).toBeInTheDocument();
    expect(
      within(changes).getAllByRole('row', { name: /^Standard deduction .*\$15,000 → \$20,000/ })
    ).not.toHaveLength(0);
    expect(screen.queryByText('Could not load the reform policy')).not.toBeInTheDocument();
    expect(
      screen.getByText(/stored results are shown as they were calculated/i)
    ).toBeInTheDocument();
  });

  test('given API v1 did not report the removed parameter then a recompute waits until its row is removed', async () => {
    // Given
    const user = userEvent.setup();
    await renderPageWithRemovedParameter([]);
    await screen.findByRole('table', { name: 'Policy changes' });
    await user.click(screen.getByRole('button', { name: /modify reform/i }));
    await user.type(screen.getByRole('textbox', { name: 'Reform name' }), ' again');
    expect(screen.getByRole('button', { name: 'Save and recompute' })).toBeDisabled();
    expect(screen.getByText(/the model no longer has/i)).toHaveTextContent(REMOVED_US_PARAMETER);

    // When
    // The row is named by its path, capitalized as a breadcrumb is.
    await user.click(
      screen.getByRole('button', {
        name: (name) => name.toLowerCase() === `remove ${REMOVED_US_PARAMETER}`.toLowerCase(),
      })
    );

    // Then
    expect(screen.getByRole('button', { name: 'Save and recompute' })).toBeEnabled();
    expect(screen.queryByText(/the model no longer has/i)).not.toBeInTheDocument();

    // When — the row comes back
    await user.click(screen.getByRole('button', { name: /restore 1 removed/i }));

    // Then
    expect(screen.getByRole('button', { name: 'Save and recompute' })).toBeDisabled();
    expect(screen.getByText(/the model no longer has/i)).toHaveTextContent(REMOVED_US_PARAMETER);
  });

  test('given a comparison that sets a removed parameter API v1 did not report then a recompute stays off and says why', async () => {
    // Given
    const user = userEvent.setup();
    compared.policyId = SAVED_BASELINE_POLICY_METADATA.id;
    POLICIES.set(SAVED_BASELINE_POLICY_METADATA.id, {
      ...SAVED_BASELINE_POLICY_METADATA,
      policy_json: REFORM_WITH_REMOVED_PARAMETER_METADATA.policy_json,
      missing_parameters: [],
    });
    await renderPageOnCatalog();
    const changes = await screen.findByRole('table', { name: 'Policy changes' });
    expect(within(changes).getByText(REMOVED_US_PARAMETER)).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: /modify reform/i }));
    await user.type(screen.getByRole('textbox', { name: 'Reform name' }), ' again');

    // Then — no row to remove: the comparison itself has to change, in Build
    expect(screen.getByRole('button', { name: 'Save and recompute' })).toBeDisabled();
    expect(screen.getByText(/a recompute cannot compare with it/i)).toHaveTextContent(
      REMOVED_US_PARAMETER
    );
    expect(screen.getByRole('button', { name: 'Edit in Build' })).toBeEnabled();
  });

  test('given a named comparison whose policy cannot be read then a recompute stays off, and trying again reads it', async () => {
    // Given — this browser's record names the comparison, whatever becomes of its policy
    const user = userEvent.setup();
    compared.policyId = SAVED_BASELINE_POLICY_METADATA.id;
    saveComparison('Plan B');
    await renderPageWithRemovedParameter([]);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the baseline policy'
    );
    expect(screen.getByText('Compared with Plan B')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /modify reform/i }));
    await user.type(screen.getByRole('textbox', { name: 'Reform name' }), ' again');

    // When — the reform's own removed parameter goes
    await user.click(
      screen.getByRole('button', {
        name: (name) => name.toLowerCase() === `remove ${REMOVED_US_PARAMETER}`.toLowerCase(),
      })
    );

    // Then — nothing says what the comparison sets, so nothing is saved or run
    expect(screen.getByRole('button', { name: 'Save and recompute' })).toBeDisabled();
    expect(screen.getByText(/the baseline policy could not be loaded/i)).toBeInTheDocument();

    // When — the policy can be read again
    POLICIES.set(SAVED_BASELINE_POLICY_METADATA.id, SAVED_BASELINE_POLICY_METADATA);
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    await waitFor(() =>
      expect(screen.queryByText('Could not load the baseline policy')).not.toBeInTheDocument()
    );
    expect(await screen.findByText('Compared with Plan B')).toBeInTheDocument();
  });

  test('given a comparison recorded without a name then its removed parameter still keeps a recompute off', async () => {
    // Given
    const user = userEvent.setup();
    compared.policyId = SAVED_BASELINE_POLICY_METADATA.id;
    saveComparison('');
    POLICIES.set(SAVED_BASELINE_POLICY_METADATA.id, {
      ...SAVED_BASELINE_POLICY_METADATA,
      policy_json: REFORM_WITH_REMOVED_PARAMETER_METADATA.policy_json,
      missing_parameters: [],
    });
    await renderPageOnCatalog();

    // When
    await screen.findByRole('table', { name: 'Policy changes' });
    await user.click(screen.getByRole('button', { name: /modify reform/i }));
    await user.type(screen.getByRole('textbox', { name: 'Reform name' }), ' again');

    // Then — it is no comparison with current law
    expect(screen.getByText('Compared with Custom baseline policy')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save and recompute' })).toBeDisabled();
    expect(screen.getByText(/a recompute cannot compare with it/i)).toHaveTextContent(
      REMOVED_US_PARAMETER
    );
  });
});
