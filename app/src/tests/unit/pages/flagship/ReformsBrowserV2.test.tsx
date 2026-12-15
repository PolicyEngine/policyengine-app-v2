import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ReformsPage from '@/pages/flagship/Reforms.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  requestsSent,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import {
  BROWSER_REFORM_ON_V2_POLICY,
  KEPT_DEDUCTION_CHANGE,
  SAVED_V2_POLICY,
  SAVED_V2_POLICY_ID,
  TRANSFERRED_V2_POLICY,
  TRANSFERRED_V2_POLICY_ID,
} from '@/tests/fixtures/pages/flagship/reformsBrowserV2Mocks';
import type { Reform } from '@/types/ingredients/Reform';

/**
 * The Reforms page after the switch (V3_API_ROUTES 'v2') where accounts
 * don't exist, so saved reforms are kept only in this browser. Only the
 * report store, the bill feed, runs and the dynamics are stubbed: the
 * reforms go through the real store, and every request it sends is
 * answered by the fetch stub.
 */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: vi.fn(), isRunning: false, error: null }),
}));

vi.mock('@/api/flagshipReportStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/flagshipReportStore')>()),
  getFlagshipReportStore: () => ({ findMine: async () => [] }),
}));

vi.mock('@/api/billFeed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/billFeed')>()),
  fetchTrackerBills: async () => [],
}));

const REFORMS_KEY = 'reforms';
const TRANSFER_DIALOG_NAME = 'This reform uses parameters the model no longer has';
/** API v1's policy routes (`/us/policy`, `/us/policy/{id}`), which nothing after the switch may call. */
const V1_POLICY_ROUTE = '/us/policy';

/** The reforms this browser keeps, as stored. */
function storedReforms(): Reform[] {
  return JSON.parse(localStorage.getItem(REFORMS_KEY) ?? '[]');
}

function renderReforms() {
  renderWithCountry(
    <QueryClientProvider client={testQueryClient()}>
      <ReformsPage />
    </QueryClientProvider>,
    'us',
    '/us/reforms?filter=yours'
  );
}

describe('ReformsPage on the v2 routes with reforms kept only in this browser', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(REFORMS_KEY, JSON.stringify([BROWSER_REFORM_ON_V2_POLICY]));
    fetchStub = stubPublicApiFetch({
      '/v2/model-catalog/parameters': (url) =>
        jsonResponse({
          status: 'ok',
          message: null,
          result: catalogParametersResult(url.searchParams.getAll('name')),
        }),
      [`/v2/policies/${SAVED_V2_POLICY_ID}`]: () => jsonResponse(v2ItemEnvelope(SAVED_V2_POLICY)),
      [`/v2/policies/${TRANSFERRED_V2_POLICY_ID}`]: () =>
        jsonResponse(v2ItemEnvelope(TRANSFERRED_V2_POLICY)),
      '/v2/policies': () => jsonResponse(v2ItemEnvelope(TRANSFERRED_V2_POLICY), 201),
      // Answered as API v1 would, so a request here shows in the requests sent, not as a failure.
      [V1_POLICY_ROUTE]: () =>
        jsonResponse({ status: 'ok', message: null, result: { policy_id: '95762' } }),
    });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given a reform whose v2 policy sets parameters the model no longer has then its card says so and its transfer dialog names them', async () => {
    // Given
    const user = userEvent.setup();
    renderReforms();

    // When
    expect(await screen.findByText('Uses parameters the model no longer has')).toBeInTheDocument();
    await user.click(screen.getByText(BROWSER_REFORM_ON_V2_POLICY.label!));

    // Then
    const dialog = await screen.findByRole('dialog', { name: TRANSFER_DIALOG_NAME });
    expect(within(dialog).getByText(REMOVED_US_PARAMETER)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Transfer to a new policy' })).toBeEnabled();
  });

  test('given Transfer then the reform is kept on a new v2 policy and nothing goes to the v1 policy route', async () => {
    // Given
    const user = userEvent.setup();
    renderReforms();
    await user.click(await screen.findByText(BROWSER_REFORM_ON_V2_POLICY.label!));
    const dialog = await screen.findByRole('dialog', { name: TRANSFER_DIALOG_NAME });

    // When
    await user.click(within(dialog).getByRole('button', { name: 'Transfer to a new policy' }));

    // Then
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(requestsSent(fetchStub)).toContain('POST /v2/policies');
    expect(
      requestsSent(fetchStub).filter((request) => request.split(' ')[1].startsWith(V1_POLICY_ROUTE))
    ).toEqual([]);
    expect(storedReforms()).toEqual([
      expect.objectContaining({
        id: BROWSER_REFORM_ON_V2_POLICY.id,
        label: BROWSER_REFORM_ON_V2_POLICY.label,
        policyId: null,
        v2PolicyId: TRANSFERRED_V2_POLICY_ID,
        parameters: [KEPT_DEDUCTION_CHANGE],
      }),
    ]);
  });
});
