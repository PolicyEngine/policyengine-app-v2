import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import {
  BASELINE_RESULT,
  calculationResponse,
  CREATED_HOUSEHOLD_ID,
  CUSTOM_BASELINE_POLICY_ID,
  HOUSEHOLD_YEAR,
  REFORM_POLICY_ID,
  REFORM_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/** A second bill's reform, run earlier in the session. */
const OTHER_REFORM_POLICY_ID = '11111';

const mockCreateHousehold = vi.fn();
const mockFetchHouseholdCalculation = vi.fn();

vi.mock('@/api/household', () => ({
  createHousehold: (...args: unknown[]) => mockCreateHousehold(...args),
}));
vi.mock('@/api/householdCalculation', () => ({
  fetchHouseholdCalculationWithBundle: async (...args: unknown[]) =>
    calculationResponse(await mockFetchHouseholdCalculation(...args)),
}));
// The v2 household builder, tested on its own, stands in by its state.
vi.mock('@/components/household/HouseholdBuilderForm', () => ({
  default: ({ household, year }: any) => (
    <span data-testid="state">
      {String(
        (Object.values(household.householdData.households ?? {})[0] as any)?.state_name?.[year] ??
          ''
      )}
    </span>
  ),
}));
vi.mock('@/utils/HouseholdValidation', () => ({
  HouseholdValidation: { isReadyForSimulation: () => ({ isValid: true, errors: [] }) },
}));
vi.mock('@/api/budgetWindow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/budgetWindow')>()),
  fetchBudgetWindow: async () => ({ status: 'computing', result: null, progress: 10 }),
}));

type Policies = { baselinePolicyId?: string; reformPolicyId?: string };

function reportView(queryClient: QueryClient, policies: Policies) {
  return (
    <QueryClientProvider client={queryClient}>
      <ReportView
        title="Bigger CTC"
        sourceNote="Hand-built"
        provisions={[]}
        year={HOUSEHOLD_YEAR}
        region="state/ny"
        {...policies}
        output={null}
        pending={<p>Waiting for the full results</p>}
        calibration={null}
        trackRecord={null}
      />
    </QueryClientProvider>
  );
}

function renderReport(policies: Policies) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(reportView(queryClient, policies));
  return {
    ...view,
    rerenderWith: (next: Policies) => view.rerender(reportView(queryClient, next)),
  };
}

describe('ReportView household', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateHousehold.mockResolvedValue({ result: { household_id: CREATED_HOUSEHOLD_ID } });
    mockFetchHouseholdCalculation.mockImplementation(
      async (_country: string, _household: string, policyId: string) =>
        policyId === CUSTOM_BASELINE_POLICY_ID ? BASELINE_RESULT : REFORM_RESULT
    );
  });

  test("given a custom baseline then the household runs against the report's baseline", async () => {
    const user = userEvent.setup();
    renderReport({
      baselinePolicyId: CUSTOM_BASELINE_POLICY_ID,
      reformPolicyId: REFORM_POLICY_ID,
    });

    await user.click(screen.getByRole('tab', { name: 'Household' }));
    await user.click(screen.getByRole('button', { name: 'Create and simulate a new household' }));
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    await waitFor(() => expect(mockFetchHouseholdCalculation).toHaveBeenCalledTimes(2));
    expect(mockFetchHouseholdCalculation.mock.calls.map(([, , policyId]) => policyId)).toEqual([
      CUSTOM_BASELINE_POLICY_ID,
      REFORM_POLICY_ID,
    ]);
    expect(await screen.findByRole('region', { name: 'Household impact' })).toHaveTextContent(
      `Single · no children · ${HOUSEHOLD_YEAR}`
    );
  });

  test('given no policies yet then the household tab waits with the report', async () => {
    const user = userEvent.setup();
    renderReport({});

    await user.click(screen.getByRole('tab', { name: 'Household' }));

    expect(screen.getByText('A household runs once the full results start.')).toBeInTheDocument();
    expect(screen.getByText('Waiting for the full results')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Calculate' })).not.toBeInTheDocument();
  });

  test('given new policies after a run then the household tab starts again', async () => {
    const user = userEvent.setup();
    const policies = {
      baselinePolicyId: CUSTOM_BASELINE_POLICY_ID,
      reformPolicyId: REFORM_POLICY_ID,
    };
    const { rerenderWith } = renderReport(policies);

    await user.click(screen.getByRole('tab', { name: 'Household' }));
    await user.click(screen.getByRole('button', { name: 'Create and simulate a new household' }));
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();

    rerenderWith({ ...policies, reformPolicyId: OTHER_REFORM_POLICY_ID });

    expect(screen.queryByRole('region', { name: 'Household impact' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create and simulate a new household' })
    ).toBeInTheDocument();
    expect(mockFetchHouseholdCalculation).toHaveBeenCalledTimes(2);
  });
});
