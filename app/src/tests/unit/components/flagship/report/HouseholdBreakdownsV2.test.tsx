import { configureStore } from '@reduxjs/toolkit';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { V2HouseholdCalculationRequest } from '@/api/v2HouseholdCalculations';
import HouseholdBreakdowns, {
  HouseholdVariationKeeper,
  type HouseholdBreakdownSource,
  type HouseholdBreakdownView,
  type HouseholdVariationSource,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import { HOUSEHOLD_VARIATION_VARIABLES } from '@/libs/flagship/householdTabVariables';
import { v2StoredHouseholdKeys } from '@/libs/queryKeys';
import metadataReducer from '@/reducers/metadataReducer';
import { TEST_CURRENT_LAW_ID } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  calculationItem,
  calculationOutput,
  US_SINGLE_PARENT_REFORM_SITUATION,
  V2_CALCULATION_IDS,
  V2_REFORM_POLICY_ID,
} from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  US_SINGLE_PARENT,
  US_SINGLE_PARENT_CALCULATED_IN_V1_NAMES,
  US_SINGLE_PARENT_V2_BODY,
  V2_CODEC_YEAR,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import type { HouseholdCalculationData } from '@/types/calculation/household';
import { HOUSEHOLD_VARIATION_POINT_COUNT } from '@/utils/householdVariationAxes';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockCalculate = vi.fn();
const mockFetchStoredHousehold = vi.fn();
const mockFetchPolicyById = vi.fn();
vi.mock('@/api/v2HouseholdCalculations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdCalculations')>()),
  calculateV2Household: (...args: unknown[]) => mockCalculate(...args),
}));
vi.mock('@/api/v2Households', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Households')>()),
  fetchV2Household: (...args: unknown[]) => mockFetchStoredHousehold(...args),
}));
vi.mock('@/api/policy', () => ({
  fetchPolicyById: (...args: unknown[]) => mockFetchPolicyById(...args),
}));
// The variation pages, tested on their own: stand-ins show the variations they
// are given, whether they were asked to leave out the SPM methodology footnote
// and to offer variables before they are calculated, and the variable their
// owner charts; their buttons pick a variable, as the page's menu does.
function variationStandIn(label: string) {
  return function VariationPageStandIn({
    baselineVariation,
    reformVariation,
    hideSpmFootnote,
    offerUncalculatedVariables,
    selectedVariable,
    onSelectedVariableChange,
  }: {
    baselineVariation?: { householdData?: { people?: Record<string, unknown> } } | null;
    reformVariation?: unknown;
    hideSpmFootnote?: boolean;
    offerUncalculatedVariables?: boolean;
    selectedVariable?: string;
    onSelectedVariableChange?: (variable: string) => void;
  }) {
    return (
      <div
        aria-label={label}
        data-hides-spm-footnote={String(!!hideSpmFootnote)}
        data-offers-uncalculated-variables={String(!!offerUncalculatedVariables)}
        data-charted-variable={selectedVariable ?? 'the page default'}
      >
        {[
          Object.keys(baselineVariation?.householdData?.people ?? {}).join(', '),
          reformVariation ? 'with reform' : 'baseline only',
        ].join(' · ')}
        <button type="button" onClick={() => onSelectedVariableChange?.('snap')}>
          Chart SNAP
        </button>
        <button type="button" onClick={() => onSelectedVariableChange?.('self_employment_income')}>
          Chart self-employment income
        </button>
      </div>
    );
  };
}
vi.mock('@/pages/report-output/earnings-variation/EarningsVariationSubPage', () => ({
  default: variationStandIn('Earnings variation'),
}));
vi.mock('@/pages/report-output/marginal-tax-rates/MarginalTaxRatesSubPage', () => ({
  default: variationStandIn('Marginal tax rates'),
}));

const STORED_SINGLE_PARENT = storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data);

/** A US household run on the v2 routes: current law against a v2 reform policy. */
const V2_SOURCE: HouseholdBreakdownSource = {
  countryId: 'us',
  year: V2_CODEC_YEAR,
  householdId: STORED_V2_HOUSEHOLD_ID,
  baselinePolicyId: String(TEST_CURRENT_LAW_ID),
  reformPolicyId: V2_REFORM_POLICY_ID,
  baseline: US_SINGLE_PARENT_CALCULATED_IN_V1_NAMES as unknown as HouseholdCalculationData,
  reform: US_SINGLE_PARENT_CALCULATED_IN_V1_NAMES as unknown as HouseholdCalculationData,
  gains: true,
};

/** The same household's variation, as the Household tab starts it once the household is stored. */
const V2_VARIATION_SOURCE: HouseholdVariationSource = {
  countryId: 'us',
  year: V2_CODEC_YEAR,
  householdId: STORED_V2_HOUSEHOLD_ID,
  baselinePolicyId: String(TEST_CURRENT_LAW_ID),
  reformPolicyId: V2_REFORM_POLICY_ID,
  household: US_SINGLE_PARENT.toV1CreationPayload().data as unknown as HouseholdCalculationData,
};

/** The earnings axis the single parent's variation sends: "you", the head, is first. */
const EXPECTED_AXES = [
  [
    {
      name: 'employment_income',
      period: V2_CODEC_YEAR,
      min: 0,
      max: 200000,
      count: HOUSEHOLD_VARIATION_POINT_COUNT,
      index: 0,
    },
  ],
];

function storeWithCurrentLaw() {
  return configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentLawId: TEST_CURRENT_LAW_ID,
      },
    },
  });
}

/** Another household stored on API v2, which the standalone report can show next. */
const ANOTHER_STORED_HOUSEHOLD_ID = '7b7b7b7b-7b7b-4b7b-8b7b-7b7b7b7b7b7b';

function renderBreakdowns(
  view: HouseholdBreakdownView,
  source = V2_SOURCE,
  queryClient: QueryClient = testQueryClient(),
  variationStartedAt?: number
) {
  const store = storeWithCurrentLaw();
  const Harness = ({
    current,
    shownSource,
  }: {
    current: HouseholdBreakdownView;
    shownSource: HouseholdBreakdownSource;
  }) => (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <HouseholdBreakdowns
          view={current}
          source={shownSource}
          variationStartedAt={variationStartedAt}
        />
      </QueryClientProvider>
    </Provider>
  );
  const rendered = render(<Harness current={view} shownSource={source} />);
  return {
    ...rendered,
    show: (next: HouseholdBreakdownView) =>
      rendered.rerender(<Harness current={next} shownSource={source} />),
    showSource: (next: HouseholdBreakdownSource) =>
      rendered.rerender(<Harness current={view} shownSource={next} />),
  };
}

/** Each policy's calculation across earnings, as the simulation service answers it. */
async function calculatedUnder({ policyId }: V2HouseholdCalculationRequest) {
  return policyId === V2_REFORM_POLICY_ID
    ? calculationItem({
        calculation_id: V2_CALCULATION_IDS.REFORM,
        policy_id: V2_REFORM_POLICY_ID,
        result: calculationOutput({ household: US_SINGLE_PARENT_REFORM_SITUATION }),
      })
    : calculationItem();
}

/** Whether a calculation was asked for SNAP: the variable the tests pick. */
const asksForSnap = (request: V2HouseholdCalculationRequest) =>
  request.variables?.includes('snap') ?? false;

/** Picks a variable on the earnings variation page, through its stand-in. */
async function pickOnEarningsVariation(buttonName: string) {
  const user = userEvent.setup();
  const page = await screen.findByLabelText('Earnings variation');
  await user.click(within(page).getByRole('button', { name: buttonName }));
}

function renderKeeper(queryClient: QueryClient) {
  return render(
    <Provider store={storeWithCurrentLaw()}>
      <QueryClientProvider client={queryClient}>
        <HouseholdVariationKeeper source={V2_VARIATION_SOURCE} />
      </QueryClientProvider>
    </Provider>
  );
}

describe('HouseholdBreakdowns with v3 on the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchStoredHousehold.mockResolvedValue(STORED_SINGLE_PARENT);
    mockCalculate.mockImplementation(calculatedUnder);
  });

  test('given earnings variation then the stored household is calculated across earnings under each policy, with the variables its charts read', async () => {
    // When
    renderBreakdowns('earnings-variation');

    // Then
    await waitFor(() => expect(mockCalculate).toHaveBeenCalledTimes(2));
    expect(mockCalculate.mock.calls.map(([request]) => request)).toEqual([
      {
        countryId: 'us',
        householdId: STORED_V2_HOUSEHOLD_ID,
        policyId: null,
        axes: EXPECTED_AXES,
        variables: [...HOUSEHOLD_VARIATION_VARIABLES],
      },
      {
        countryId: 'us',
        householdId: STORED_V2_HOUSEHOLD_ID,
        policyId: V2_REFORM_POLICY_ID,
        axes: EXPECTED_AXES,
        variables: [...HOUSEHOLD_VARIATION_VARIABLES],
      },
    ]);
    expect(mockFetchPolicyById).not.toHaveBeenCalled();
  });

  test('given earnings variation then the page offers variables before they are calculated', async () => {
    // When
    renderBreakdowns('earnings-variation');

    // Then
    expect(await screen.findByLabelText('Earnings variation')).toHaveAttribute(
      'data-offers-uncalculated-variables',
      'true'
    );
  });

  test('given a variable picked that the variation lacks then the household is calculated across earnings again under each policy, with that variable too, and charted', async () => {
    // Given
    renderBreakdowns('earnings-variation');

    // When
    await pickOnEarningsVariation('Chart SNAP');

    // Then
    await waitFor(() =>
      expect(screen.getByLabelText('Earnings variation')).toHaveAttribute(
        'data-charted-variable',
        'snap'
      )
    );
    expect(
      mockCalculate.mock.calls
        .slice(2)
        .map(([request]) => [request.policyId, request.axes, request.variables])
    ).toEqual([
      [null, EXPECTED_AXES, [...HOUSEHOLD_VARIATION_VARIABLES, 'snap']],
      [V2_REFORM_POLICY_ID, EXPECTED_AXES, [...HOUSEHOLD_VARIATION_VARIABLES, 'snap']],
    ]);
  });

  test('given a variable picked that the variation lacks then its calculation shows its own progress', async () => {
    // Given
    mockCalculate.mockImplementation((request: V2HouseholdCalculationRequest) =>
      request.variables?.includes('snap') ? new Promise(() => {}) : calculatedUnder(request)
    );
    renderBreakdowns('earnings-variation');

    // When
    await pickOnEarningsVariation('Chart SNAP');

    // Then
    expect(
      await screen.findByText('Calculating the household across earnings')
    ).toBeInTheDocument();
    expect(screen.queryByText(/Both views use this one calculation/)).not.toBeInTheDocument();
  });

  test('given a picked variable still calculating then leaving for marginal tax rates and coming back keeps its calculation', async () => {
    // Given
    mockCalculate.mockImplementation((request: V2HouseholdCalculationRequest) =>
      asksForSnap(request) ? new Promise(() => {}) : calculatedUnder(request)
    );
    const { show } = renderBreakdowns('earnings-variation');
    await pickOnEarningsVariation('Chart SNAP');
    await screen.findByText('Calculating the household across earnings');

    // When
    show('marginal-tax-rates');
    await screen.findByLabelText('Marginal tax rates');
    show('earnings-variation');
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));

    // Then
    expect(screen.getByText('Calculating the household across earnings')).toBeInTheDocument();
    expect(mockCalculate.mock.calls.filter(([request]) => asksForSnap(request))).toHaveLength(2);
  });

  test('given a picked variable whose calculation fails then the failure names it, and the reader can go back to the chart of net income', async () => {
    // Given
    const user = userEvent.setup();
    mockCalculate.mockImplementation((request: V2HouseholdCalculationRequest) =>
      asksForSnap(request)
        ? Promise.reject(new Error('The simulation service is unavailable.'))
        : calculatedUnder(request)
    );
    renderBreakdowns('earnings-variation');

    // When
    await pickOnEarningsVariation('Chart SNAP');

    // Then
    expect(await screen.findByText('Could not calculate snap across earnings')).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Chart net income instead' }));

    // Then
    expect(await screen.findByLabelText('Earnings variation')).toHaveAttribute(
      'data-charted-variable',
      'household_net_income'
    );
  });

  test('given both sides of a picked variable’s calculation failed then Try again calculates both again', async () => {
    // Given
    const user = userEvent.setup();
    let pickedFailuresLeft = 2;
    mockCalculate.mockImplementation((request: V2HouseholdCalculationRequest) => {
      if (!asksForSnap(request)) {
        return calculatedUnder(request);
      }
      if (pickedFailuresLeft > 0) {
        pickedFailuresLeft -= 1;
        return Promise.reject(new Error('The simulation service is unavailable.'));
      }
      return new Promise(() => {});
    });
    renderBreakdowns('earnings-variation');
    await pickOnEarningsVariation('Chart SNAP');

    // When
    await user.click(await screen.findByRole('button', { name: /try again/i }));

    // Then
    await waitFor(() =>
      expect(mockCalculate.mock.calls.filter(([request]) => asksForSnap(request))).toHaveLength(4)
    );
    expect(
      await screen.findByText('Calculating the household across earnings')
    ).toBeInTheDocument();
  });

  test('given both sides of the variation failed then Try again calculates both again', async () => {
    // Given
    const user = userEvent.setup();
    mockCalculate
      .mockRejectedValueOnce(new Error('The simulation service is unavailable.'))
      .mockRejectedValueOnce(new Error('The simulation service is unavailable.'));
    renderBreakdowns('earnings-variation');

    // When
    await user.click(await screen.findByRole('button', { name: /try again/i }));

    // Then
    expect(await screen.findByLabelText('Earnings variation')).toHaveTextContent('with reform');
    expect(mockCalculate).toHaveBeenCalledTimes(4);
  });

  test('given both sides of the variation failed then the failure names both', async () => {
    // Given
    mockCalculate
      .mockRejectedValueOnce(new Error('The simulation service is unavailable.'))
      .mockRejectedValueOnce(new Error('The simulation service is unavailable.'));

    // When
    renderBreakdowns('earnings-variation');

    // Then
    expect(
      await screen.findByText('Could not calculate the baseline and the reform across earnings')
    ).toBeInTheDocument();
  });

  test('given the variation failed long after it started then Try again shows its progress from the retry', async () => {
    // Given: the Household tab started the variation ten minutes ago
    const user = userEvent.setup();
    mockCalculate
      .mockRejectedValueOnce(new Error('The simulation service is unavailable.'))
      .mockRejectedValueOnce(new Error('The simulation service is unavailable.'))
      .mockReturnValue(new Promise(() => {}));
    renderBreakdowns('earnings-variation', V2_SOURCE, testQueryClient(), Date.now() - 10 * 60_000);

    // When
    await user.click(await screen.findByRole('button', { name: /try again/i }));

    // Then
    expect(
      await screen.findByText('Calculating the household across earnings')
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Taking longer than usual; still calculating')
    ).not.toBeInTheDocument();
  });

  test('given a variable picked that the variation lacks then its calculations are refused, not calculated without it, if the model API v2 runs lacks it', async () => {
    // Given
    renderBreakdowns('earnings-variation');

    // When
    await pickOnEarningsVariation('Chart SNAP');

    // Then
    await waitFor(() => expect(mockCalculate).toHaveBeenCalledTimes(4));
    expect(mockCalculate.mock.calls.map(([request]) => request.unknownVariables)).toEqual([
      undefined,
      undefined,
      'refuse',
      'refuse',
    ]);
  });

  test('given a variable picked for one household then another household opens on the chart of net income', async () => {
    // Given
    const { showSource } = renderBreakdowns('earnings-variation');
    await pickOnEarningsVariation('Chart SNAP');
    await waitFor(() =>
      expect(screen.getByLabelText('Earnings variation')).toHaveAttribute(
        'data-charted-variable',
        'snap'
      )
    );

    // When
    showSource({ ...V2_SOURCE, householdId: ANOTHER_STORED_HOUSEHOLD_ID });

    // Then
    await waitFor(() =>
      expect(screen.getByLabelText('Earnings variation')).toHaveAttribute(
        'data-charted-variable',
        'the page default'
      )
    );
  });

  test('given one of the household’s own inputs picked then it is charted from the variation, with nothing more calculated', async () => {
    // Given
    renderBreakdowns('earnings-variation', {
      ...V2_SOURCE,
      householdInputs: ['self_employment_income'],
    });

    // When
    await pickOnEarningsVariation('Chart self-employment income');

    // Then
    await waitFor(() =>
      expect(screen.getByLabelText('Earnings variation')).toHaveAttribute(
        'data-charted-variable',
        'self_employment_income'
      )
    );
    expect(mockCalculate).toHaveBeenCalledTimes(2);
  });

  test('given both variations then the earnings variation page shows them in the v1 names', async () => {
    // When
    renderBreakdowns('earnings-variation');

    // Then
    expect(await screen.findByLabelText('Earnings variation')).toHaveTextContent(
      'you, your first dependent · with reform'
    );
  });

  test('given the variation still calculating then its progress shows', async () => {
    // Given
    mockCalculate.mockReturnValue(new Promise(() => {}));

    // When
    renderBreakdowns('earnings-variation');

    // Then
    expect(
      await screen.findByText('Calculating the household across earnings')
    ).toBeInTheDocument();
  });

  test('given a variation that fails then it says why and can be asked for again', async () => {
    // Given
    const user = userEvent.setup();
    mockCalculate.mockRejectedValueOnce(new Error('The simulation service is unavailable.'));

    // When
    renderBreakdowns('earnings-variation');
    await user.click(await screen.findByRole('button', { name: /try again/i }));

    // Then
    expect(await screen.findByLabelText('Earnings variation')).toBeInTheDocument();
    expect(mockCalculate).toHaveBeenCalledTimes(3);
  });

  test('given marginal tax rates after the earnings variation then the same calculations serve both', async () => {
    // Given
    const { show } = renderBreakdowns('earnings-variation');
    await screen.findByLabelText('Earnings variation');

    // When
    show('marginal-tax-rates');

    // Then
    expect(await screen.findByLabelText('Marginal tax rates')).toHaveTextContent('with reform');
    expect(mockCalculate).toHaveBeenCalledTimes(2);
  });

  test.each([
    ['earnings-variation', 'Earnings variation'],
    ['marginal-tax-rates', 'Marginal tax rates'],
  ] as const)(
    'given the %s page then it hides the SPM methodology footnote, as app v3 does on the API v1 routes',
    async (view, pageLabel) => {
      // When
      renderBreakdowns(view);

      // Then
      expect(await screen.findByLabelText(pageLabel)).toHaveAttribute(
        'data-hides-spm-footnote',
        'true'
      );
    }
  );

  test('given a baseline-only household then only current law is calculated', async () => {
    // When
    renderBreakdowns('earnings-variation', {
      ...V2_SOURCE,
      reformPolicyId: V2_SOURCE.baselinePolicyId,
    });

    // Then
    expect(await screen.findByLabelText('Earnings variation')).toHaveTextContent('baseline only');
    expect(mockCalculate).toHaveBeenCalledTimes(1);
  });

  test('given the stored household already in the session then it is not read again', async () => {
    // Given
    const queryClient = testQueryClient();
    queryClient.setQueryData(
      v2StoredHouseholdKeys.byId('us', STORED_V2_HOUSEHOLD_ID),
      STORED_SINGLE_PARENT
    );

    // When
    renderBreakdowns('earnings-variation', V2_SOURCE, queryClient);

    // Then
    expect(await screen.findByLabelText('Earnings variation')).toBeInTheDocument();
    expect(mockFetchStoredHousehold).not.toHaveBeenCalled();
  });

  test('given the variation kept in the background since the household was stored then opening a chart calculates nothing more', async () => {
    // Given
    const queryClient = testQueryClient();
    renderKeeper(queryClient);
    await waitFor(() => expect(mockCalculate).toHaveBeenCalledTimes(2));

    // When
    renderBreakdowns('earnings-variation', V2_SOURCE, queryClient);

    // Then
    expect(await screen.findByLabelText('Earnings variation')).toHaveTextContent('with reform');
    expect(mockCalculate).toHaveBeenCalledTimes(2);
    expect(mockFetchPolicyById).not.toHaveBeenCalled();
  });
});
