import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import {
  API_V1_REFORM_POLICY_JSON,
  apiV1ReportHouseholdRoutes,
  CALCULATE_FULL_PATH,
  householdUnderPolicyPath,
} from '@/tests/fixtures/components/flagship/report/apiV1ReportHouseholdMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  BASELINE_POLICY_ID,
  HOUSEHOLD_YEAR,
  REFORM_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';

/** App v3 on API v2's routes: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

// The household builder, tested on its own, is left out: the starter household runs.
vi.mock('@/components/household/HouseholdBuilderForm', () => ({ default: () => null }));
vi.mock('@/utils/HouseholdValidation', () => ({
  HouseholdValidation: { isReadyForSimulation: () => ({ isValid: true, errors: [] }) },
}));

type FetchStub = ReturnType<typeof stubPublicApiFetch>;

/** The API v2 routes a household calculated on API v2 is stored and calculated through. */
const apiV2HouseholdRequests = (fetchStub: FetchStub) =>
  fetchStub.mock.calls
    .map(([input]) => publicApiPathOf(input))
    .filter((path) => path.startsWith('/v2/reports') || path.startsWith('/v2/households'));

/**
 * An API v1 report's page (FlagshipReportPage): its policies are API v1
 * policies, and it provides no ReportCalculationRoutesContext, so its
 * sections read the context's default, 'v1'.
 */
async function calculateHouseholdOnApiV1Report() {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={testQueryClient()}>
      <ReportView
        title="Larger standard deduction"
        sourceNote=""
        provisions={[]}
        year={HOUSEHOLD_YEAR}
        region="us"
        baselinePolicyId={BASELINE_POLICY_ID}
        reformPolicyId={REFORM_POLICY_ID}
        output={null}
        calibration={null}
        trackRecord={null}
      />
    </QueryClientProvider>
  );
  await user.click(screen.getByRole('tab', { name: 'Household' }));
  await user.click(
    await screen.findByRole('button', { name: 'Create and simulate a new household' })
  );
  await user.click(screen.getByRole('button', { name: 'Calculate' }));
}

describe('the Household tab of an API v1 report, with V3_API_ROUTES at v2', () => {
  let fetchStub: FetchStub;

  beforeEach(async () => {
    fetchStub = stubPublicApiFetch(apiV1ReportHouseholdRoutes());
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    cleanup();
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given a household then API v1 calculates it under the report's two policies", async () => {
    // When
    await calculateHouseholdOnApiV1Report();

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(requestsTo(fetchStub, householdUnderPolicyPath(BASELINE_POLICY_ID))).toHaveLength(1);
    expect(requestsTo(fetchStub, householdUnderPolicyPath(REFORM_POLICY_ID))).toHaveLength(1);
    expect(apiV2HouseholdRequests(fetchStub)).toEqual([]);
  });

  test("given a calculated household then its earnings variation sends the API v1 policies' changes", async () => {
    // When
    await calculateHouseholdOnApiV1Report();

    // Then
    await waitFor(() => expect(requestsTo(fetchStub, CALCULATE_FULL_PATH)).toHaveLength(2));
    const policiesSent = fetchStub.mock.calls
      .filter(([input]) => publicApiPathOf(input) === CALCULATE_FULL_PATH)
      .map(([, init]) => JSON.parse(String(init?.body)).policy);
    expect(policiesSent).toEqual(expect.arrayContaining([{}, API_V1_REFORM_POLICY_JSON]));
  });

  test('given the varying earnings chart is opened then it shows the API v1 calculation running', async () => {
    // Given
    const user = userEvent.setup();
    await calculateHouseholdOnApiV1Report();
    await screen.findByRole('region', { name: 'Household impact' });

    // When
    await user.click(screen.getByRole('tab', { name: 'Varying earnings' }));

    // Then
    expect(
      await screen.findByText('Calculating the household across earnings')
    ).toBeInTheDocument();
    expect(requestsTo(fetchStub, CALCULATE_FULL_PATH)).toHaveLength(2);
  });
});
