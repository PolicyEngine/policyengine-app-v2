import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { HouseholdCalculationResult } from '@/api/householdCalculation';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import type {
  FlagshipHouseholdRun,
  HouseholdCalculationProvenance,
} from '@/libs/flagship/householdRun';
import HouseholdReportPage from '@/pages/flagship/HouseholdReport.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  HOUSEHOLD_REFORM_POLICY_ID,
  householdPolicyRoutes,
  v1PolicyPath,
} from '@/tests/fixtures/hooks/useFlagshipHouseholdPoliciesMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { BASELINE_RESULT, REFORM_RESULT } from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  US_SINGLE_PARENT,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import { READY_TO_RUN } from '@/tests/fixtures/pages/flagship/householdReportPageMocks';
import { REPRODUCTION_SIMULATIONS } from '@/tests/fixtures/pages/report-output/reproduce-in-python/householdSPMReproductionMocks';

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
 * A side's model version, SPM settings and SPM receipt, as a US
 * household's Python block needs them to reproduce it.
 */
function reproducibleProvenance(sideIndex: number): HouseholdCalculationProvenance {
  const output = REPRODUCTION_SIMULATIONS[sideIndex].output as HouseholdCalculationResult;
  return {
    policyengineBundle: output.policyengine_bundle ?? null,
    spmConfig: output.spm_config,
    spmProvenance: output.spm_provenance,
  };
}

/** The run API v2 answers with: one household report of the stored household under each policy. */
const V2_RUN: FlagshipHouseholdRun = {
  householdId: STORED_V2_HOUSEHOLD_ID,
  baseline: BASELINE_RESULT,
  reform: REFORM_RESULT,
  netIncome: { baseline: 71000, reform: 72000, change: 1000 },
  components: [],
  programs: [],
  provenance: { baseline: reproducibleProvenance(0), reform: reproducibleProvenance(1) },
  report: { reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT, runId: V2_HOUSEHOLD_REPORT_IDS.RUN },
};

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
    // Unmounted first: clearing the metadata moves current law's ID, which
    // a mounted page would then read as a policy.
    cleanup();
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given a reform saved as a /v2/policies record then the Policy section shows the reform's changes", async () => {
    // When
    await calculateReport();

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy' });
    expect(await within(policy).findByText('Policy information')).toBeVisible();
    expect(policy).not.toHaveTextContent('No policy changes for this report');
  });

  test("given current law named by API v2's own ID then the Policy section's baseline column is current law", async () => {
    // When
    await calculateReport(V2_CURRENT_LAW_POLICY_ID);

    // Then
    const policy = await screen.findByRole('region', { name: 'Policy' });
    expect(await within(policy).findByText('Policy information')).toBeVisible();
    expect(policy).toHaveTextContent('(CURRENT LAW / BASELINE)');
    expect(policy).not.toHaveTextContent('(BASELINE)');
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
    expect(requestsTo(fetchStub, v1PolicyPath(HOUSEHOLD_REFORM_POLICY_ID))).toEqual([]);
  });
});
