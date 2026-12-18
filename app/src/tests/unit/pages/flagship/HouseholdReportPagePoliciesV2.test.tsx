import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import HouseholdReportPage from '@/pages/flagship/HouseholdReport.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import {
  CURRENT_LAW_POLICY_ID,
  HOUSEHOLD_REFORM_POLICY_ID,
  householdPolicyRoutes,
  v1PolicyPath,
} from '@/tests/fixtures/hooks/useFlagshipHouseholdPoliciesMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  US_SINGLE_PARENT,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import { READY_TO_RUN } from '@/tests/fixtures/pages/flagship/householdReportPageMocks';
import {
  HOUSEHOLD_REFORM_POLICY_VALUE,
  V2_RUN,
} from '@/tests/fixtures/pages/flagship/householdReportPagePoliciesV2Mocks';

/**
 * The standalone household report's Policy section and Reproduce in
 * Python with app v3 on API v2: the policies it calculated are read as
 * API v2 stores them (`/v2/policies`). No route renders the page before
 * the switch.
 */

/** App v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockRunV2Household = vi.fn();
vi.mock('@/libs/flagship/v2HouseholdRun', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v2HouseholdRun')>()),
  runV2FlagshipHousehold: (...args: unknown[]) => mockRunV2Household(...args),
}));
vi.mock('@/hooks/useFlagshipStores', () => ({
  useV3SavedWork: () => ({ account: null, scope: 'test' }),
  useFlagshipReportStore: () => ({ store: { create: vi.fn() }, isAccount: false, scope: 'test' }),
}));
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: 'ready', message: null, retry: vi.fn() }),
}));
vi.mock('@/components/household/HouseholdBuilderForm', () => ({
  default: () => <div aria-label="Household builder" />,
}));
vi.mock('@/components/flagship/report/household/HouseholdBreakdowns', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/components/flagship/report/household/HouseholdBreakdowns')
  >()),
  default: () => <div aria-label="Breakdown" />,
}));
vi.mock('@/utils/HouseholdValidation', () => ({
  HouseholdValidation: { isReadyForSimulation: () => READY_TO_RUN },
}));

/**
 * The page as Build opens it after the switch: current law, unless another
 * baseline is given, against a `/v2/policies` reform.
 */
async function calculateReport(baselinePolicyId?: string) {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={testQueryClient()}>
      <HouseholdReportPage
        countryId="us"
        year={V2_CODEC_YEAR}
        household={US_SINGLE_PARENT}
        baselinePolicyId={baselinePolicyId}
        reformPolicyId={HOUSEHOLD_REFORM_POLICY_ID}
        reformLabel="Standard deduction increase"
      />
    </QueryClientProvider>
  );
  await user.click(screen.getByRole('button', { name: 'Calculate' }));
}

describe('HouseholdReportPage policies with app v3 on API v2', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockRunV2Household.mockResolvedValue(V2_RUN);
    fetchStub = stubPublicApiFetch(householdPolicyRoutes());
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    // Unmounted first, so that no render after the metadata is cleared
    // sends a request once the fetch stub is gone.
    cleanup();
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given a reform saved as a /v2/policies record then the Policy section shows the reform's changes", async () => {
    // When
    await calculateReport();

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy' });
    const table = await within(policy).findByRole('table', { name: 'Parameters' });
    expect(
      within(table)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toContain(HOUSEHOLD_REFORM_POLICY_VALUE);
    expect(policy).not.toHaveTextContent('No policy changes for this report');
  });

  test('given a calculated report then its Policy section has the heading Policy', async () => {
    // When
    await calculateReport();

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy' });
    expect(within(policy).getByRole('heading', { level: 2, name: 'Policy' })).toBeVisible();
  });

  test("given current law named by API v2's own ID then the Policy section compares the reform with current law alone", async () => {
    // When
    await calculateReport(V2_CURRENT_LAW_POLICY_ID);

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy' });
    const table = await within(policy).findByRole('table', { name: 'Parameters' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Change', 'Current law', 'Reform']);
  });

  test('given a reform saved as a /v2/policies record then its Python block reproduces it, and the baseline block does not', async () => {
    // When
    await calculateReport();

    // Then
    const reformBlock = await screen.findByRole('region', { name: 'Reform simulation' });
    await waitFor(() => expect(reformBlock).toHaveTextContent(STANDARD_DEDUCTION_SINGLE));
    expect(screen.getByRole('region', { name: 'Baseline simulation' })).not.toHaveTextContent(
      STANDARD_DEDUCTION_SINGLE
    );
  });

  test("given the report's policies then API v1's policy route is never asked", async () => {
    // When
    await calculateReport();

    // Then
    const reformBlock = await screen.findByRole('region', { name: 'Reform simulation' });
    await waitFor(() => expect(reformBlock).toHaveTextContent(STANDARD_DEDUCTION_SINGLE));
    expect([
      ...requestsTo(fetchStub, v1PolicyPath(CURRENT_LAW_POLICY_ID)),
      ...requestsTo(fetchStub, v1PolicyPath(HOUSEHOLD_REFORM_POLICY_ID)),
    ]).toEqual([]);
  });
});
