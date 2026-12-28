import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { HouseholdCalculationResult } from '@/api/householdCalculation';
import { UK_CLAIMANT_OR_PARTNER_VARIABLE, type Household } from '@/models/Household';
import HouseholdReportPage from '@/pages/flagship/HouseholdReport.page';
import metadataReducer from '@/reducers/metadataReducer';
import {
  EDITED_FAMILY_HOUSEHOLD,
  FAMILY_HOUSEHOLD,
  FAMILY_LABEL,
  RETIRED_HOUSEHOLD,
  RETIRED_LABEL,
  routeRequests,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_IDS,
  storedV2HouseholdItem,
  TWO_YEAR_FAMILY_HOUSEHOLD,
  UK_HOME_LABEL,
  UK_HOME_ROW,
  userHouseholdItem,
  V2_HOUSEHOLD_IDS,
  v2HouseholdItem,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  createTestApiContext,
  errorResponse,
  itemResponse,
  pageResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import { REPRODUCTION_SIMULATIONS } from '@/tests/fixtures/components/flagship/report/household/householdSPMReproductionMocks';
import { formulatedWithRow } from '@/tests/fixtures/components/flagship/report/pythonCodeBlockMocks';
import {
  BASELINE_POLICY_ID,
  BASELINE_RESULT,
  BASELINE_RUN_BUNDLE,
  calculationResponse,
  CREATED_HOUSEHOLD_ID,
  HOUSEHOLD_YEAR,
  REFORM_POLICY_ID,
  REFORM_RESULT,
  REFORM_RUN_BUNDLE,
  UK_BASELINE_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  BUILDER_PEOPLE,
  ROLE_TEST_YEAR,
  singleParentWithAdultDependant,
  UK_METADATA_WITH_CLAIMANT_ROLES,
  ukBuilderMetadata,
} from '@/tests/fixtures/models/builderClaimantRolesMocks';
import {
  LATER_MODEL_YEAR,
  MODEL_YEARS,
  NOT_READY_TO_RUN,
  policyMetadata,
  READY_TO_RUN,
  REFORM_PARAMETER,
  REFORM_PARAMETER_METADATA,
  REFORM_POLICY_JSON,
} from '@/tests/fixtures/pages/flagship/householdReportPageMocks';
import type { MetadataState } from '@/types/metadata';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/**
 * App v3's standalone household report: one household under a baseline
 * and, optionally, a reform (issues #498, #1095, #1096). No route renders
 * it: see `pages/flagship/householdEntryPoints.ts`.
 */

const mockCreateHousehold = vi.fn();
const mockFetchHouseholdCalculation = vi.fn();
const mockFetchPolicyById = vi.fn();
const mockSavedWork = vi.fn();

vi.mock('@/api/household', () => ({
  createHousehold: (...args: unknown[]) => mockCreateHousehold(...args),
}));
/** A calculation's matching SPM settings and receipt, as API v1 reports them. */
const SPM_REPRODUCTION_OUTPUT = REPRODUCTION_SIMULATIONS[0].output as HouseholdCalculationResult;
/** The SPM settings and receipt each calculation reports; none unless a test gives them. */
let mockSpmProvenance: Pick<HouseholdCalculationResult, 'spm_config' | 'spm_provenance'> = {};
vi.mock('@/api/householdCalculation', () => ({
  fetchHouseholdCalculationWithBundle: async (...args: unknown[]) => {
    const [, , policyId] = args as [string, string, string];
    return calculationResponse(await mockFetchHouseholdCalculation(...args), {
      policyengine_bundle:
        policyId === BASELINE_POLICY_ID ? BASELINE_RUN_BUNDLE : REFORM_RUN_BUNDLE,
      ...mockSpmProvenance,
    });
  },
}));
vi.mock('@/api/policy', () => ({
  fetchPolicyById: (...args: unknown[]) => mockFetchPolicyById(...args),
}));

vi.mock('@/hooks/useParameterMetadata', () => ({
  useParameterMetadata: () => ({ parameters: REFORM_PARAMETER_METADATA, isReady: true }),
}));
vi.mock('@/hooks/useFlagshipStores', () => ({
  useV3SavedWork: () => mockSavedWork(),
}));
// The household builder, tested on its own: a stand-in shows the household
// and makes the builder's own changes.
vi.mock('@/components/household/HouseholdBuilderForm', () => ({
  default: ({
    household,
    year,
    onChange,
    disabled,
  }: {
    household: Household;
    year: string;
    onChange: (household: Household) => void;
    disabled?: boolean;
  }) => {
    const { maritalStatus, numChildren } = household.deriveBuilderComposition(year);
    return (
      <div aria-label="Household builder" data-disabled={String(!!disabled)}>
        <span>{`${maritalStatus} · ${numChildren}`}</span>
        <button
          type="button"
          onClick={() =>
            onChange(household.setPersonVariableAtYear('you', 'tip_income', year, 6000))
          }
        >
          Add tip income
        </button>
        <button
          type="button"
          onClick={() => onChange(household.withBuilderMaritalStatus(year, 'single'))}
        >
          Make single
        </button>
      </div>
    );
  },
}));
// The v2 breakdowns, tested on their own: a stand-in shows what each is
// given, and the variation run's keeper a stand-in naming its household.
vi.mock('@/components/flagship/report/household/HouseholdBreakdowns', async (importOriginal) => {
  const { useEffect } = await import('react');
  function BreakdownStandIn({ view, source, variationStartedAt, onVariationOpen }: any) {
    // As the breakdowns do: a variation output opening asks for its run.
    const opensVariation = view === 'earnings-variation' || view === 'marginal-tax-rates';
    useEffect(() => {
      if (opensVariation) {
        onVariationOpen?.();
      }
    }, [opensVariation, onVariationOpen]);
    return (
      <div
        aria-label="Breakdown"
        data-inputs={(source.householdInputs ?? []).join(' ')}
        data-variation-started-at={variationStartedAt ?? ''}
      >
        {[view, source.baselinePolicyId, source.reformPolicyId].join(' · ')}
      </div>
    );
  }
  return {
    ...(await importOriginal<
      typeof import('@/components/flagship/report/household/HouseholdBreakdowns')
    >()),
    default: BreakdownStandIn,
    HouseholdVariationKeeper: ({ source }: any) => (
      <div aria-label="Variation run" data-household={source.householdId} />
    ),
  };
});
// The model's variables: ready, as on the v1 routes, unless a test says otherwise.
const mockV3Variables = vi.fn();
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => mockV3Variables(),
}));
const mockHouseholdValidation = vi.fn();
vi.mock('@/utils/HouseholdValidation', () => ({
  HouseholdValidation: { isReadyForSimulation: () => mockHouseholdValidation() },
}));

/** UK model information that defines the claimant and partner roles. */
const UK_ROLE_METADATA = ukBuilderMetadata(UK_METADATA_WITH_CLAIMANT_ROLES);

function renderReport(
  props: Partial<React.ComponentProps<typeof HouseholdReportPage>> = {},
  /** The model information the store holds; none loaded unless given. */
  modelMetadata?: MetadataState
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const initialMetadata = modelMetadata ?? metadataReducer(undefined, { type: 'test/init' });
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...initialMetadata,
        economyOptions: {
          ...initialMetadata.economyOptions,
          time_period: MODEL_YEARS.map((year) => ({ name: year, label: String(year) })),
        },
      },
    },
  });
  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <HouseholdReportPage
          countryId="us"
          year={HOUSEHOLD_YEAR}
          baselinePolicyId={BASELINE_POLICY_ID}
          {...props}
        />
      </QueryClientProvider>
    </Provider>,
    props.countryId ?? 'us'
  );
}

async function calculate() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Calculate' }));
  return user;
}

/** The household the report sent to API v1's `/{country}/household` route. */
const createdPayload = (callIndex = 0) => mockCreateHousehold.mock.calls[callIndex][0];

describe('HouseholdReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockV3Variables.mockReturnValue({ status: 'ready', message: null, retry: vi.fn() });
    mockSpmProvenance = {};
    mockHouseholdValidation.mockReturnValue(READY_TO_RUN);
    mockSavedWork.mockReturnValue({ account: null, scope: 'browser' });
    mockFetchPolicyById.mockImplementation(async (countryId: string, policyId: string) =>
      policyMetadata(countryId, policyId)
    );
    mockCreateHousehold.mockResolvedValue({ result: { household_id: CREATED_HOUSEHOLD_ID } });
    mockFetchHouseholdCalculation.mockImplementation(
      async (_country: string, _household: string, policyId: string) =>
        policyId === BASELINE_POLICY_ID ? BASELINE_RESULT : REFORM_RESULT
    );
  });

  test('given a household and a reform then the change in its net income is reported', async () => {
    renderReport({ household: FAMILY_HOUSEHOLD, reformPolicyId: REFORM_POLICY_ID });

    await calculate();

    const result = await screen.findByRole('region', { name: 'Household impact' });
    expect(
      within(result).getByText('Annual net income gain').previousElementSibling
    ).toHaveTextContent('$1,000');
    expect(mockFetchHouseholdCalculation.mock.calls.map((call) => call[2])).toEqual([
      BASELINE_POLICY_ID,
      REFORM_POLICY_ID,
    ]);
  });

  test('given a household and a reform then its result has the heading "Household impact"', async () => {
    renderReport({ household: FAMILY_HOUSEHOLD, reformPolicyId: REFORM_POLICY_ID });

    await calculate();

    const result = await screen.findByRole('region', { name: 'Household impact' });
    const heading = screen.getByRole('heading', { level: 3, name: 'Household impact' });
    expect(heading).toBeVisible();
    // The heading and the result share one card.
    expect(heading.parentElement).toContainElement(result);
  });

  test.each([
    ['a reform', { reformPolicyId: REFORM_POLICY_ID }, 'Household impact'],
    ['no reform', {}, 'Household net income'],
  ])(
    'given %s then the variation run, once opened, keeps its start time as the reader moves between the outputs',
    async (_case, reportProps, resultName) => {
      renderReport({ household: FAMILY_HOUSEHOLD, ...reportProps });
      const user = await calculate();
      const result = await screen.findByRole('region', { name: resultName });
      expect(screen.queryByLabelText('Variation run')).not.toBeInTheDocument();

      await user.click(within(result).getByRole('tab', { name: 'Varying earnings' }));
      const startedAt = within(result)
        .getByLabelText('Breakdown')
        .getAttribute('data-variation-started-at');
      expect(startedAt).toMatch(/^\d+$/);
      expect(screen.getByLabelText('Variation run')).toHaveAttribute(
        'data-household',
        String(CREATED_HOUSEHOLD_ID)
      );

      await user.click(within(result).getByRole('tab', { name: 'Marginal tax rates' }));
      expect(within(result).getByLabelText('Breakdown')).toHaveAttribute(
        'data-variation-started-at',
        startedAt
      );

      await user.click(within(result).getByRole('tab', { name: 'Net income' }));
      await user.click(within(result).getByRole('tab', { name: 'Varying earnings' }));
      expect(within(result).getByLabelText('Breakdown')).toHaveAttribute(
        'data-variation-started-at',
        startedAt
      );
      expect(screen.getByLabelText('Variation run')).toBeInTheDocument();
    }
  );

  test('given the same household calculated again after its result cleared then its variation run waits for an output to open, then starts afresh', async () => {
    renderReport({ household: FAMILY_HOUSEHOLD });
    const user = await calculate();
    const firstResult = await screen.findByRole('region', { name: 'Household net income' });
    await user.click(within(firstResult).getByRole('tab', { name: 'Varying earnings' }));
    expect(screen.getByLabelText('Variation run')).toBeInTheDocument();
    const firstStartedAt = within(firstResult)
      .getByLabelText('Breakdown')
      .getAttribute('data-variation-started-at');

    // Another year clears the result; back in its own year, the household
    // calculates as before, and its result is the one already held.
    const yearSelect = screen.getByRole('combobox', { name: 'Year' });
    await user.selectOptions(yearSelect, LATER_MODEL_YEAR);
    await user.selectOptions(yearSelect, HOUSEHOLD_YEAR);
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    const secondResult = await screen.findByRole('region', { name: 'Household net income' });
    expect(mockCreateHousehold).toHaveBeenCalledTimes(1);

    expect(screen.queryByLabelText('Variation run')).not.toBeInTheDocument();
    expect(within(secondResult).queryByLabelText('Breakdown')).toHaveAttribute(
      'data-variation-started-at',
      ''
    );

    // Opened again a minute later, the run starts afresh, with that time.
    const realNow = Date.now.bind(Date);
    const aMinuteLater = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 60_000);
    try {
      await user.click(within(secondResult).getByRole('tab', { name: 'Varying earnings' }));
    } finally {
      aMinuteLater.mockRestore();
    }
    expect(screen.getByLabelText('Variation run')).toBeInTheDocument();
    const secondStartedAt = within(secondResult)
      .getByLabelText('Breakdown')
      .getAttribute('data-variation-started-at');
    expect(Number(secondStartedAt)).toBeGreaterThanOrEqual(Number(firstStartedAt) + 60_000);
  });

  test.each([
    ['a reform', { reformPolicyId: REFORM_POLICY_ID }, 'Household impact'],
    ['no reform', {}, 'Household net income'],
  ])(
    'given %s calculated with SPM settings then app v3 shows no SPM methodology footnote, and Reproduce in Python uses the settings',
    async (_case, reportProps, resultName) => {
      mockSpmProvenance = {
        spm_config: SPM_REPRODUCTION_OUTPUT.spm_config,
        spm_provenance: SPM_REPRODUCTION_OUTPUT.spm_provenance,
      };
      renderReport({ household: FAMILY_HOUSEHOLD, ...reportProps });

      await calculate();

      await screen.findByRole('region', { name: resultName });
      expect(
        screen.queryByRole('region', { name: 'SPM point calculation methodology' })
      ).not.toBeInTheDocument();
      const reproduce = await screen.findByRole('region', { name: 'Reproduce in Python' });
      expect(
        within(reproduce).getByRole('region', { name: 'Baseline simulation' })
      ).toHaveTextContent(SPM_REPRODUCTION_OUTPUT.spm_config!.forecast_content_sha256!);
    }
  );

  test("given SPM settings and a reform then each Python block's code pins its own calculation's .py and policyengine-us versions", async () => {
    // With SPM settings and their receipt the blocks show code; without
    // them, this household's blocks show only the reason there is none.
    mockSpmProvenance = {
      spm_config: SPM_REPRODUCTION_OUTPUT.spm_config,
      spm_provenance: SPM_REPRODUCTION_OUTPUT.spm_provenance,
    };
    renderReport({ household: FAMILY_HOUSEHOLD, reformPolicyId: REFORM_POLICY_ID });

    await calculate();

    const reproduce = await screen.findByRole('region', { name: 'Reproduce in Python' });
    expect(
      within(reproduce).getByRole('region', { name: 'Baseline simulation' })
    ).toHaveTextContent(
      `"policyengine[us]==${BASELINE_RUN_BUNDLE.policyengine_version}" "policyengine-us==${BASELINE_RUN_BUNDLE.model_version}"`
    );
    expect(within(reproduce).getByRole('region', { name: 'Reform simulation' })).toHaveTextContent(
      `"policyengine[us]==${REFORM_RUN_BUNDLE.policyengine_version}" "policyengine-us==${REFORM_RUN_BUNDLE.model_version}"`
    );
  });

  test("given no reform then it reports the household's net income under the baseline alone", async () => {
    renderReport({ household: FAMILY_HOUSEHOLD });

    await calculate();

    const result = await screen.findByRole('region', { name: 'Household net income' });
    expect(within(result).getByRole('group', { name: 'Annual net income' })).toHaveTextContent(
      '$72,000'
    );
    expect(screen.queryByText(/^Annual net income (gain|loss|change)$/)).not.toBeInTheDocument();
    expect(mockFetchHouseholdCalculation).toHaveBeenCalledTimes(1);
  });

  test('given the reform is the baseline then the report is baseline-only', async () => {
    renderReport({ household: FAMILY_HOUSEHOLD, reformPolicyId: BASELINE_POLICY_ID });

    await calculate();

    expect(await screen.findByRole('region', { name: 'Household net income' })).toBeVisible();
    expect(mockFetchHouseholdCalculation).toHaveBeenCalledTimes(1);
  });

  test('given a baseline-only result then its tabs open the breakdowns under the baseline alone', async () => {
    renderReport({ household: FAMILY_HOUSEHOLD });
    const user = await calculate();
    const result = await screen.findByRole('region', { name: 'Household net income' });

    await user.click(within(result).getByRole('tab', { name: 'Marginal tax rates' }));

    expect(within(result).getByLabelText('Breakdown')).toHaveTextContent(
      `marginal-tax-rates · ${BASELINE_POLICY_ID} · ${BASELINE_POLICY_ID}`
    );
  });

  test("given a result then the household's inputs, the policy and Reproduce in Python follow it", async () => {
    renderReport({ household: FAMILY_HOUSEHOLD, reformPolicyId: REFORM_POLICY_ID });

    await calculate();

    const inputs = await screen.findByRole('region', { name: 'Household inputs' });
    expect(inputs).toHaveTextContent('Population information');
    // The reform here sets no parameters.
    expect(await screen.findByRole('region', { name: 'Policy' })).toHaveTextContent(
      'No policy changes for this report'
    );
    const reproduce = await screen.findByRole('region', { name: 'Reproduce in Python' });
    // The section heads its code itself, as the Policy section does.
    expect(
      within(reproduce).getByRole('heading', { level: 2, name: 'Reproduce in Python' })
    ).toBeVisible();
    expect(within(reproduce).getByRole('heading', { name: 'Baseline simulation' })).toBeVisible();
    expect(within(reproduce).getByRole('heading', { name: 'Reform simulation' })).toBeVisible();
    // The DataFrame code of issue #1095 is offered here.
    expect(
      within(reproduce).getByRole('switch', { name: 'Include a pandas DataFrame' })
    ).toBeInTheDocument();
    // Each block is pinned to the .py bundle its own calculation reported,
    // and its card names that bundle's .py version.
    expect(
      within(reproduce).getByRole('region', { name: 'Baseline simulation' })
    ).toHaveTextContent(formulatedWithRow(BASELINE_RUN_BUNDLE.policyengine_version!));
    expect(within(reproduce).getByRole('region', { name: 'Reform simulation' })).toHaveTextContent(
      formulatedWithRow(REFORM_RUN_BUNDLE.policyengine_version!)
    );
  });

  test('given both policies then each Python block reproduces its own policy', async () => {
    mockFetchHouseholdCalculation.mockResolvedValue(UK_BASELINE_RESULT);
    mockFetchPolicyById.mockImplementation(async (countryId: string, policyId: string) =>
      policyMetadata(countryId, policyId, policyId === REFORM_POLICY_ID ? REFORM_POLICY_JSON : {})
    );
    renderReport({ countryId: 'uk', reformPolicyId: REFORM_POLICY_ID });

    await calculate();

    const reformBlock = await screen.findByRole('region', { name: 'Reform simulation' });
    await waitFor(() => expect(reformBlock).toHaveTextContent(REFORM_PARAMETER));
    expect(screen.getByRole('region', { name: 'Baseline simulation' })).not.toHaveTextContent(
      REFORM_PARAMETER
    );
  });

  test("given the baseline's policy failing to load then no Python block is given the reform's policy", async () => {
    mockFetchHouseholdCalculation.mockResolvedValue(UK_BASELINE_RESULT);
    mockFetchPolicyById.mockImplementation(async (countryId: string, policyId: string) => {
      if (policyId === BASELINE_POLICY_ID) {
        throw new Error('Policy could not be loaded');
      }
      return policyMetadata(countryId, policyId, REFORM_POLICY_JSON);
    });
    renderReport({ countryId: 'uk', reformPolicyId: REFORM_POLICY_ID });

    await calculate();

    expect(await screen.findByText("The report's policies could not be loaded")).toBeVisible();
    const baselineBlock = screen.getByRole('region', { name: 'Baseline simulation' });
    expect(baselineBlock).toHaveTextContent(
      "Load this simulation's household and policy to generate its code."
    );
    expect(baselineBlock).not.toHaveTextContent(REFORM_PARAMETER);
  });

  test('given a failed calculation then trying again calculates the same household again', async () => {
    mockFetchHouseholdCalculation.mockRejectedValueOnce(new Error('Household calculation failed'));
    renderReport({ household: FAMILY_HOUSEHOLD });
    const user = await calculate();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    const result = await screen.findByRole('region', { name: 'Household net income' });
    expect(within(result).getByRole('group', { name: 'Annual net income' })).toHaveTextContent(
      '$72,000'
    );
    expect(mockFetchHouseholdCalculation).toHaveBeenCalledTimes(2);
  });

  test('given a failed calculation and the household then edited so it cannot run, trying again asks for the household that failed', async () => {
    mockFetchHouseholdCalculation.mockRejectedValueOnce(new Error('Household calculation failed'));
    renderReport({ household: FAMILY_HOUSEHOLD });
    const user = await calculate();
    await screen.findByRole('button', { name: 'Try again' });

    mockHouseholdValidation.mockReturnValue(NOT_READY_TO_RUN);
    await user.click(screen.getByRole('button', { name: 'Add tip income' }));
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await screen.findByRole('region', { name: 'Household net income' });
    expect(mockCreateHousehold).toHaveBeenCalledTimes(2);
    expect(
      mockCreateHousehold.mock.calls.map((call) => call[0].data.people.you.tip_income)
    ).toEqual([undefined, undefined]);
  });

  test('given the household calculated and unchanged then there is nothing new to calculate', async () => {
    renderReport({ household: FAMILY_HOUSEHOLD });
    const user = await calculate();
    await screen.findByRole('region', { name: 'Household net income' });

    expect(screen.getByRole('button', { name: 'Calculate' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add tip income' }));

    expect(screen.getByRole('button', { name: 'Calculate' })).toBeEnabled();
  });

  test.each([
    ['a household', { household: FAMILY_HOUSEHOLD }],
    ['a saved household', { savedHousehold: SAVED_FAMILY }],
  ])(
    "given %s from another year then the report opens it in the report's year",
    async (_opening, openingProps) => {
      renderReport({ ...openingProps, year: LATER_MODEL_YEAR });

      await calculate();

      await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(1));
      expect(createdPayload().data.people.you.age).toEqual({ [LATER_MODEL_YEAR]: 30 });
      expect(screen.getByRole('combobox', { name: 'Year' })).toHaveValue(LATER_MODEL_YEAR);
    }
  );

  test('given the household edited after its result then the result still describes the household calculated', async () => {
    renderReport({ household: FAMILY_HOUSEHOLD });
    const user = await calculate();
    const result = await screen.findByRole('region', { name: 'Household net income' });

    await user.click(screen.getByRole('button', { name: 'Make single' }));

    expect(result).toHaveTextContent('Married · 2 children');
    expect(result).not.toHaveTextContent('Single');
  });

  test("given another year then the household's inputs move to it before it runs (issue #498)", async () => {
    const user = userEvent.setup();
    renderReport({ household: FAMILY_HOUSEHOLD });

    expect(
      within(screen.getByRole('combobox', { name: 'Year' }))
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['2026', '2027']);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Year' }), LATER_MODEL_YEAR);
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(1));
    expect(createdPayload().data.people.you.age).toEqual({ [LATER_MODEL_YEAR]: 30 });
  });

  test('given another year after a result then the result clears until the next calculation', async () => {
    renderReport({ household: FAMILY_HOUSEHOLD });
    const user = await calculate();
    await screen.findByRole('region', { name: 'Household net income' });

    await user.selectOptions(screen.getByRole('combobox', { name: 'Year' }), LATER_MODEL_YEAR);

    expect(screen.queryByRole('region', { name: 'Household net income' })).not.toBeInTheDocument();
  });

  test('given a household with tip income then the earnings variation offers it (issue #1096)', async () => {
    const user = userEvent.setup();
    renderReport({ household: FAMILY_HOUSEHOLD });

    await user.click(screen.getByRole('button', { name: 'Add tip income' }));
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    const result = await screen.findByRole('region', { name: 'Household net income' });
    await user.click(within(result).getByRole('tab', { name: 'Varying earnings' }));

    expect(within(result).getByLabelText('Breakdown')).toHaveAttribute('data-inputs', 'tip_income');
  });

  test('given a new US household then it starts on national poverty thresholds', async () => {
    renderReport();

    await calculate();

    await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(1));
    expect(createdPayload().spm).toEqual({ geography_kind: 'national' });
  });

  test('given a UK household and no reform then it runs in the UK and reads in pounds', async () => {
    mockFetchHouseholdCalculation.mockResolvedValue(UK_BASELINE_RESULT);
    renderReport({ countryId: 'uk' });

    await calculate();

    const result = await screen.findByRole('region', { name: 'Household net income' });
    expect(within(result).getByRole('group', { name: 'Annual net income' })).toHaveTextContent(
      '£24,940'
    );
    expect(mockFetchHouseholdCalculation.mock.calls[0][0]).toBe('uk');
    expect(createdPayload().spm).toBeUndefined();
  });

  test('given a UK lone parent and their adult child then they are sent with their claimant and partner roles, and the result is not out of date', async () => {
    mockFetchHouseholdCalculation.mockResolvedValue(UK_BASELINE_RESULT);
    renderReport(
      { countryId: 'uk', household: singleParentWithAdultDependant() },
      UK_ROLE_METADATA
    );

    await calculate();

    await screen.findByRole('region', { name: 'Household net income' });
    const sentPeople = createdPayload().data.people;
    expect(sentPeople[BUILDER_PEOPLE.YOU][UK_CLAIMANT_OR_PARTNER_VARIABLE]).toEqual({
      [ROLE_TEST_YEAR]: true,
    });
    expect(sentPeople[BUILDER_PEOPLE.FIRST_DEPENDANT][UK_CLAIMANT_OR_PARTNER_VARIABLE]).toEqual({
      [ROLE_TEST_YEAR]: false,
    });
    expect(screen.getByRole('button', { name: 'Calculate' })).toBeDisabled();
  });

  test('given a UK household sent with its roles then Reproduce in Python reproduces it with them', async () => {
    mockFetchHouseholdCalculation.mockResolvedValue(UK_BASELINE_RESULT);
    renderReport(
      { countryId: 'uk', household: singleParentWithAdultDependant() },
      UK_ROLE_METADATA
    );

    await calculate();

    const reproduce = await screen.findByRole('region', { name: 'Reproduce in Python' });
    const code = within(reproduce).getByRole('region', { name: 'Baseline simulation' }).textContent;
    // The parent is the claimant, and their adult child is not a partner.
    expect(code).toMatch(new RegExp(`${UK_CLAIMANT_OR_PARTNER_VARIABLE}[^}]*True`));
    expect(code).toMatch(new RegExp(`${UK_CLAIMANT_OR_PARTNER_VARIABLE}[^}]*False`));
  });

  test("given the model's variables still loading then the report waits for them, with nothing to describe, calculate or save", () => {
    // Signed in, so the saved households and the save form would show.
    const { fetchMock, context } = createTestApiContext('us');
    mockSavedWork.mockReturnValue({ account: context, scope: 'account:test' });
    const requests = routeRequests(fetchMock, {
      'GET /v2/user-households': () => pageResponse([]),
    });
    mockV3Variables.mockReturnValue({ status: 'loading', message: null, retry: vi.fn() });
    renderReport({ household: FAMILY_HOUSEHOLD });

    expect(screen.getByRole('status', { name: 'Loading the household report' })).toBeVisible();
    expect(screen.queryByLabelText('Household builder')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Calculate' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Saved households' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Household label' })).not.toBeInTheDocument();
    expect(requests).toEqual([]);
  });

  describe('saved households', () => {
    test('given a UK lone parent and their adult child saved then they are stored with their roles, with nothing left to save', async () => {
      const user = userEvent.setup();
      const { fetchMock, context } = createTestApiContext('uk');
      mockSavedWork.mockReturnValue({ account: context, scope: 'account:test' });
      const requests = routeRequests(fetchMock, {
        'GET /v2/user-households': () => pageResponse([]),
        'POST /v2/households': (request) =>
          itemResponse(storedV2HouseholdItem(request.body, V2_HOUSEHOLD_IDS.UK_HOME), 201),
        'POST /v2/user-households': () => itemResponse(UK_HOME_ROW, 201),
      });
      renderReport(
        { countryId: 'uk', household: singleParentWithAdultDependant() },
        UK_ROLE_METADATA
      );

      await user.type(screen.getByRole('textbox', { name: 'Household label' }), UK_HOME_LABEL);
      await user.click(screen.getByRole('button', { name: 'Save household' }));

      expect(await screen.findByText('Saved')).toHaveAttribute('role', 'status');
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
      const stored = requests.find(
        (request) => request.method === 'POST' && request.path === '/v2/households'
      )?.body;
      const parent = stored?.household_data.people.find(
        (person: { source_name?: string }) => person.source_name === BUILDER_PEOPLE.YOU
      );
      expect(parent?.values[UK_CLAIMANT_OR_PARTNER_VARIABLE]).toEqual({ [ROLE_TEST_YEAR]: true });
    });

    test('given a UK household saved without its roles then opening it leaves nothing to save', async () => {
      const { fetchMock, context } = createTestApiContext('uk');
      mockSavedWork.mockReturnValue({ account: context, scope: 'account:test' });
      routeRequests(fetchMock, {
        'GET /v2/user-households': () => pageResponse([UK_HOME_ROW]),
        [`GET /v2/households/${V2_HOUSEHOLD_IDS.UK_HOME}`]: () =>
          itemResponse(v2HouseholdItem(singleParentWithAdultDependant(), V2_HOUSEHOLD_IDS.UK_HOME)),
      });
      const savedWithoutRoles = {
        ...SAVED_FAMILY,
        id: SAVED_HOUSEHOLD_IDS.UK_HOME,
        countryId: 'uk' as const,
        label: UK_HOME_LABEL,
        householdId: V2_HOUSEHOLD_IDS.UK_HOME,
        household: singleParentWithAdultDependant().withId(V2_HOUSEHOLD_IDS.UK_HOME),
      };

      renderReport({ countryId: 'uk', savedHousehold: savedWithoutRoles }, UK_ROLE_METADATA);

      // It is sent with its roles, but they add nothing for the reader to save.
      expect(await screen.findByRole('button', { name: 'Save changes' })).toBeDisabled();
    });

    /** Signed in, with the family saved; `moreRoutes` answers the saves a test makes. */
    function signedInWithFamily(moreRoutes: Parameters<typeof routeRequests>[1] = {}) {
      const { fetchMock, context } = createTestApiContext('us');
      mockSavedWork.mockReturnValue({ account: context, scope: 'account:test' });
      return routeRequests(fetchMock, {
        'GET /v2/user-households': () => pageResponse([userHouseholdItem()]),
        [`GET /v2/households/${V2_HOUSEHOLD_IDS.FAMILY}`]: () =>
          itemResponse(v2HouseholdItem(FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.FAMILY)),
        ...moreRoutes,
      });
    }

    test('given a new household saved then the report says it is saved, with nothing left to save', async () => {
      const user = userEvent.setup();
      signedInWithFamily({
        'POST /v2/households': () =>
          itemResponse(v2HouseholdItem(FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.FAMILY), 201),
        'POST /v2/user-households': () => itemResponse(userHouseholdItem(), 201),
      });
      renderReport({ household: FAMILY_HOUSEHOLD });

      await user.type(screen.getByRole('textbox', { name: 'Household label' }), FAMILY_LABEL);
      await user.click(screen.getByRole('button', { name: 'Save household' }));

      expect(await screen.findByText('Saved')).toHaveAttribute('role', 'status');
      // The stored household reads back with the same content.
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    });

    test('given a saved household chosen while a save is still running then the finished save does not take its place', async () => {
      const user = userEvent.setup();
      let finishStoring: (response: Response) => void = () => {};
      const requests = signedInWithFamily({
        'POST /v2/households': () =>
          new Promise<Response>((resolve) => {
            finishStoring = resolve;
          }),
        'POST /v2/user-households': () =>
          itemResponse(
            userHouseholdItem({
              id: SAVED_HOUSEHOLD_IDS.RETIRED,
              household_id: V2_HOUSEHOLD_IDS.RETIRED,
              name: RETIRED_LABEL,
            }),
            201
          ),
      });
      renderReport({ household: RETIRED_HOUSEHOLD });
      await user.type(screen.getByRole('textbox', { name: 'Household label' }), RETIRED_LABEL);
      await user.click(screen.getByRole('button', { name: 'Save household' }));

      await user.click(await screen.findByRole('button', { name: new RegExp(FAMILY_LABEL) }));
      finishStoring(
        itemResponse(v2HouseholdItem(RETIRED_HOUSEHOLD, V2_HOUSEHOLD_IDS.RETIRED), 201)
      );

      // The finished save's request for its saved row has gone out and been answered.
      await waitFor(() =>
        expect(
          requests.some(
            (request) => request.method === 'POST' && request.path === '/v2/user-households'
          )
        ).toBe(true)
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(screen.getByRole('button', { name: new RegExp(FAMILY_LABEL) })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(screen.getByRole('textbox', { name: 'Household label' })).toHaveValue(FAMILY_LABEL);
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    });

    test('given an edited saved household saved then it points at the edit and keeps its id', async () => {
      const user = userEvent.setup();
      const requests = signedInWithFamily({
        'POST /v2/households': (request) =>
          itemResponse(storedV2HouseholdItem(request.body, V2_HOUSEHOLD_IDS.EDITED_FAMILY), 201),
        [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
          itemResponse(userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })),
      });
      renderReport({ savedHousehold: SAVED_FAMILY });

      await user.click(screen.getByRole('button', { name: 'Add tip income' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(await screen.findByText('Saved')).toHaveAttribute('role', 'status');
      expect(requests.find((request) => request.method === 'PATCH')?.path).toBe(
        `/v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`
      );
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    });

    test('given the edit cannot be saved then the report says the changes were not saved', async () => {
      const user = userEvent.setup();
      signedInWithFamily({
        'POST /v2/households': () =>
          itemResponse(
            v2HouseholdItem(EDITED_FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.EDITED_FAMILY),
            201
          ),
        [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
          errorResponse(503, 'Saved work is temporarily unavailable.'),
      });
      renderReport({ savedHousehold: SAVED_FAMILY });

      await user.click(screen.getByRole('button', { name: 'Add tip income' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Your changes were not saved');
    });

    test('given a saved household chosen then the builder holds it, and saving edits it', async () => {
      const user = userEvent.setup();
      signedInWithFamily();
      renderReport();

      expect(screen.getByLabelText('Household builder')).toHaveTextContent('single · 0');
      await user.click(await screen.findByRole('button', { name: new RegExp(FAMILY_LABEL) }));

      expect(screen.getByLabelText('Household builder')).toHaveTextContent('married · 2');
      expect(screen.getByRole('textbox', { name: 'Household label' })).toHaveValue(FAMILY_LABEL);
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    });

    test('given a saved household with inputs in two years then the picker opens it in its own year, saying why', async () => {
      const user = userEvent.setup();
      signedInWithFamily({
        'GET /v2/user-households': () =>
          pageResponse([userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.TWO_YEAR_FAMILY })]),
        [`GET /v2/households/${V2_HOUSEHOLD_IDS.TWO_YEAR_FAMILY}`]: () =>
          itemResponse(
            v2HouseholdItem(TWO_YEAR_FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.TWO_YEAR_FAMILY)
          ),
      });
      renderReport({ year: LATER_MODEL_YEAR });

      await user.click(await screen.findByRole('button', { name: new RegExp(FAMILY_LABEL) }));

      expect(screen.getByLabelText('Household builder')).toHaveTextContent('married · 2');
      expect(screen.getByRole('combobox', { name: 'Year' })).toHaveValue(HOUSEHOLD_YEAR);
      expect(screen.getByRole('alert')).toHaveTextContent('inputs for multiple years');
    });

    test('given a calculation running then no saved household can be opened, as the builder and year cannot change', async () => {
      const user = userEvent.setup();
      signedInWithFamily();
      mockFetchHouseholdCalculation.mockReturnValue(new Promise(() => {}));
      renderReport({ household: RETIRED_HOUSEHOLD });
      const familyOption = await screen.findByRole('button', { name: new RegExp(FAMILY_LABEL) });

      await user.click(screen.getByRole('button', { name: 'Calculate' }));

      await waitFor(() => expect(familyOption).toBeDisabled());
      expect(screen.getByRole('combobox', { name: 'Year' })).toBeDisabled();
    });

    test('given a saved household opened in another year then moving it is not an edit, and a new label only renames it', async () => {
      const user = userEvent.setup();
      const requests = signedInWithFamily({
        [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: (request) =>
          itemResponse(userHouseholdItem({ name: request.body.name })),
      });
      renderReport({ savedHousehold: SAVED_FAMILY, year: LATER_MODEL_YEAR });

      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
      const label = screen.getByRole('textbox', { name: 'Household label' });
      await user.clear(label);
      await user.type(label, RETIRED_LABEL);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(await screen.findByText('Saved')).toHaveAttribute('role', 'status');
      const writes = requests.filter((request) => request.method !== 'GET');
      expect(writes.map((request) => `${request.method} ${request.path}`)).toEqual([
        `PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`,
      ]);
      expect(writes[0].body).toEqual({ name: RETIRED_LABEL });
    });

    test('given the report opened from a saved household then it is the one the save form edits', () => {
      signedInWithFamily();
      renderReport({ savedHousehold: SAVED_FAMILY });

      expect(screen.getByLabelText('Household builder')).toHaveTextContent('married · 2');
      expect(screen.getByRole('textbox', { name: 'Household label' })).toHaveValue(FAMILY_LABEL);
    });

    test('given no accounts then saved households are not offered', () => {
      renderReport({ household: FAMILY_HOUSEHOLD });

      expect(screen.getAllByText('Saved households are not available here.')).toHaveLength(2);
      expect(screen.queryByRole('textbox', { name: 'Household label' })).not.toBeInTheDocument();
    });
  });
});
