import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import type { Household } from '@/models/Household';
import HouseholdReportPage from '@/pages/flagship/HouseholdReport.page';
import metadataReducer from '@/reducers/metadataReducer';
import { TEST_CURRENT_LAW_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { V2_REFORM_POLICY_ID } from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { BASELINE_RESULT, REFORM_RESULT } from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  US_SINGLE_PARENT,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import { READY_TO_RUN } from '@/tests/fixtures/pages/flagship/householdReportPageMocks';

/** App v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockRunV2Household = vi.fn();
const mockCreateRecord = vi.fn();
vi.mock('@/libs/flagship/v2HouseholdRun', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v2HouseholdRun')>()),
  runV2FlagshipHousehold: (...args: unknown[]) => mockRunV2Household(...args),
}));
vi.mock('@/hooks/useFlagshipStores', () => ({
  useV3SavedWork: () => ({ account: null, scope: 'test' }),
  useFlagshipReportStore: () => ({
    store: { create: (...args: unknown[]) => mockCreateRecord(...args) },
    isAccount: false,
    scope: 'test',
  }),
}));
// The report's policies, tested on their own: none to show here.
vi.mock('@/hooks/useFlagshipHousehold', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipHousehold')>()),
  useFlagshipHouseholdPolicies: () => ({
    policies: [],
    isLoading: false,
    error: null,
    retry: vi.fn(),
  }),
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

/** The run API v2 answers with: one household report of the stored household under each policy. */
const V2_RUN: FlagshipHouseholdRun = {
  householdId: STORED_V2_HOUSEHOLD_ID,
  baseline: BASELINE_RESULT,
  reform: REFORM_RESULT,
  netIncome: { baseline: 71000, reform: 72000, change: 1000 },
  components: [],
  programs: [],
  provenance: { baseline: { policyengineBundle: null }, reform: { policyengineBundle: null } },
  report: { reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT, runId: V2_HOUSEHOLD_REPORT_IDS.RUN },
};

/** The saved reform (`/v2/user-policies` row) Build ran the household report from. */
const SAVED_REFORM_ID = 'efefefef-efef-4fef-8fef-efefefefefef';

function renderReport({
  reformId,
  household = US_SINGLE_PARENT,
}: { reformId?: string; household?: Household } = {}) {
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentLawId: TEST_CURRENT_LAW_ID,
      },
    },
  });
  render(
    <Provider store={store}>
      <QueryClientProvider client={testQueryClient()}>
        <HouseholdReportPage
          countryId="us"
          year={V2_CODEC_YEAR}
          household={household}
          reformPolicyId={V2_REFORM_POLICY_ID}
          reformLabel="EITC expansion"
          reformId={reformId}
        />
      </QueryClientProvider>
    </Provider>
  );
}

describe('HouseholdReportPage with app v3 on API v2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRunV2Household.mockResolvedValue(V2_RUN);
  });

  test('given a refused tract GEOID then Calculate shows the error without sending or blanking the page', async () => {
    const user = userEvent.setup();
    const refused = US_SINGLE_PARENT.setGroupVariableAtYear(
      'households',
      'your household',
      'tract_geoid',
      V2_CODEC_YEAR,
      0
    );
    renderReport({ household: refused });

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent('This household could not be calculated');
    expect(error).toHaveTextContent('tract_geoid');
    expect(error).toHaveTextContent(V2_CODEC_YEAR);
    expect(error).toHaveTextContent(/\bnot 0(?=Try again|\s|$)/);
    expect(mockRunV2Household).not.toHaveBeenCalled();
    expect(mockCreateRecord).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/\bnot 0(?=Try again|\s|$)/);
    expect(mockRunV2Household).not.toHaveBeenCalled();
    expect(mockCreateRecord).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Household builder')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Calculate' })).toBeEnabled();
    expect(screen.getByRole('combobox', { name: 'Year' })).toBeEnabled();
  });

  test('given a household calculated as a household report then the page offers to save that report', async () => {
    // Given
    const user = userEvent.setup();
    renderReport();

    // When
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // Then
    const saving = await screen.findByRole('region', { name: 'Save this report' });
    expect(saving).toContainElement(screen.getByRole('button', { name: 'Save report' }));
  });

  test('given no calculation yet then there is no report to save', () => {
    // When
    renderReport();

    // Then
    expect(screen.queryByRole('region', { name: 'Save this report' })).not.toBeInTheDocument();
  });

  test('given a run that is no household report then there is no report to save', async () => {
    // Given: a run without the report it is, as app v3's API v1 runs give one
    mockRunV2Household.mockResolvedValue({ ...V2_RUN, report: undefined });
    const user = userEvent.setup();
    renderReport();

    // When
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // Then
    await screen.findByRole('region', { name: 'Household inputs' });
    expect(screen.queryByRole('region', { name: 'Save this report' })).not.toBeInTheDocument();
  });

  test('given the saved reform the report ran then saving the report records it', async () => {
    // Given
    mockCreateRecord.mockImplementation(async (report: object) => ({
      ...report,
      id: 'lfr-household-report',
      createdAt: '2026-12-03T10:00:00Z',
    }));
    const user = userEvent.setup();
    renderReport({ reformId: SAVED_REFORM_ID });
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // When
    await user.click(await screen.findByRole('button', { name: 'Save report' }));

    // Then
    await screen.findByRole('link', { name: /Open the saved report/ });
    expect(mockCreateRecord).toHaveBeenCalledWith(
      expect.objectContaining({ reformId: SAVED_REFORM_ID, baselineReformId: null })
    );
  });
});
