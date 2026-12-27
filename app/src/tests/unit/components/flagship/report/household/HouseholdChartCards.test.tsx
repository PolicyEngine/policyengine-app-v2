import type { ReactElement } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import EarningsVariationSubPage from '@/components/flagship/report/household/EarningsVariationSubPage';
import type { HouseholdBreakdownSource } from '@/components/flagship/report/household/HouseholdBreakdowns';
import MarginalTaxRatesSubPage from '@/components/flagship/report/household/MarginalTaxRatesSubPage';
import V2HouseholdVariation from '@/components/flagship/report/household/V2HouseholdVariation';
import metadataReducer from '@/reducers/metadataReducer';
import {
  REPORT_YEAR,
  TIPS_POINT_OUTPUT,
  TIPS_VARIATION,
  VARIATION_METADATA_VARIABLES,
} from '@/tests/fixtures/libs/flagship/householdReportMocks';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';

const mockDownloadCsv = vi.fn();
vi.mock('@/utils/chartUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/chartUtils')>()),
  downloadCsv: (...args: unknown[]) => mockDownloadCsv(...args),
}));
vi.mock('@/hooks/useReportYear', () => ({ useReportYear: () => REPORT_YEAR }));
const mockVariation = vi.fn();
vi.mock('@/hooks/useV2HouseholdVariation', () => ({
  useV2HouseholdRunVariation: (request: unknown) => mockVariation(request),
}));

const VARIABLES = {
  ...VARIATION_METADATA_VARIABLES,
  household_tax: { entity: 'household', label: 'Household tax', isInputVariable: false },
};

/** The household across earnings, with one variable's values at the first of them. */
function acrossEarnings(variable: string, values: number[]): HouseholdCalculationOutput {
  const varied = structuredClone(TIPS_VARIATION);
  const { people, households } = varied.householdData as unknown as Record<
    string,
    Record<string, Record<string, unknown>>
  >;
  const owner =
    variable === 'marginal_tax_rate' ? people.you : households[Object.keys(households)[0]];
  owner[variable] = { [REPORT_YEAR]: values };
  return varied;
}

type SubPage = typeof EarningsVariationSubPage | typeof MarginalTaxRatesSubPage;

/** Draws one of the pages with the model it reads; draws another in its place when told to. */
function renderWithModel(page: ReactElement) {
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentCountry: 'us',
        version: 'test-model',
        variables: VARIABLES as any,
        entities: { person: { plural: 'people' }, household: { plural: 'households' } } as any,
      },
    },
  });
  const queryClient = new QueryClient();
  const withModel = (shown: ReactElement) => (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>{shown}</QueryClientProvider>
    </Provider>
  );
  const { rerender } = render(withModel(page));
  return { show: (next: ReactElement) => rerender(withModel(next)) };
}

function renderChart(
  Chart: SubPage,
  variations: {
    baselineVariation: HouseholdCalculationOutput;
    reformVariation?: HouseholdCalculationOutput;
    selectedVariable?: string;
  }
) {
  renderWithModel(
    <Chart
      baseline={TIPS_POINT_OUTPUT}
      reform={variations.reformVariation ? TIPS_POINT_OUTPUT : null}
      simulations={[]}
      {...variations}
    />
  );
}

/** A household report's run on API v2, whose variation API v2 calculates. */
const RUN_SOURCE = {
  countryId: 'us',
  year: REPORT_YEAR,
  householdId: 'stored-household',
  householdInputs: [],
} as unknown as HouseholdBreakdownSource;

/** When each progress drawn started; null for the shared variation's first one. */
const progressStarts: Array<number | null> = [];

/** Varying earnings of that run; its calculations are what `mockVariation` answers. */
const varyingEarningsOnApiV2 = (reform: HouseholdCalculationOutput | null = null) => (
  <V2HouseholdVariation
    view="earnings-variation"
    source={RUN_SOURCE}
    baseline={TIPS_POINT_OUTPUT}
    reform={reform}
    simulations={[]}
    renderLoading={(progress) => {
      progressStarts.push(progress?.startedAt ?? null);
      return <p>Calculating the household across earnings</p>;
    }}
  />
);

/** The answer to each variation asked for: the pick's, or the one every chart shares. */
function answerVariations(pickAnswer: { data?: HouseholdCalculationOutput; error?: Error }) {
  mockVariation.mockImplementation(({ variables, enabled }) => {
    const answer = variables.includes('household_tax') ? pickAnswer : { data: TIPS_VARIATION };
    return {
      data: enabled && answer.data ? { baseline: answer.data, reform: answer.data } : undefined,
      error: (enabled && answer.error) || null,
      refetch: vi.fn(),
    };
  });
}

/** Opens the enlarged chart and picks a variable the shared variation lacks. */
async function pickHouseholdTaxEnlarged() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Expand Varying earnings' }));
  const enlarged = await screen.findByRole('dialog', { name: 'Varying earnings' });
  await user.click(within(enlarged).getByRole('button', { name: 'Variable: Net income' }));
  await user.click(await screen.findByText('household_tax'));
}

/** The enlarged chart, still open. */
const enlargedChart = () => within(screen.getByRole('dialog', { name: 'Varying earnings' }));

/** The rows of the CSV file that the chart's button downloads. */
async function downloadedRows(): Promise<unknown[][]> {
  await userEvent.setup().click(screen.getByRole('button', { name: /CSV/ }));
  expect(mockDownloadCsv).toHaveBeenCalledTimes(1);
  return mockDownloadCsv.mock.calls[0][0];
}

describe("the household's charts across earnings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    progressStarts.length = 0;
  });

  test('given the enlarged chart then its variable menu opens once, and searches', async () => {
    // Given
    const user = userEvent.setup();
    renderChart(EarningsVariationSubPage, { baselineVariation: TIPS_VARIATION });
    await user.click(screen.getByRole('button', { name: 'Expand Varying earnings' }));
    const enlarged = await screen.findByRole('dialog', { name: 'Varying earnings' });

    // When
    await user.click(within(enlarged).getByRole('button', { name: 'Variable: Net income' }));

    // Then
    const search = await screen.findByPlaceholderText('Search variables...');
    await waitFor(() => expect(search).toHaveFocus());
    // The open menu has the keyboard and the wheel to itself, so that its list
    // scrolls: the enlarged chart behind it takes neither.
    expect(enlarged.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  test('given a calculated variable picked in the enlarged chart then it is charted there, still enlarged', async () => {
    // Given
    const user = userEvent.setup();
    renderChart(EarningsVariationSubPage, {
      baselineVariation: acrossEarnings('household_tax', [0, 100]),
    });
    await user.click(screen.getByRole('button', { name: 'Expand Varying earnings' }));
    const enlarged = await screen.findByRole('dialog', { name: 'Varying earnings' });
    await user.click(within(enlarged).getByRole('button', { name: 'Variable: Net income' }));

    // When
    await user.click(await screen.findByText('household_tax'));

    // Then
    expect(
      within(screen.getByRole('dialog', { name: 'Varying earnings' })).getByRole('button', {
        name: 'Variable: Household tax',
      })
    ).toBeInTheDocument();
  });

  describe.each([
    ['one policy', null],
    ['a reform', TIPS_POINT_OUTPUT],
  ])('a picked variable that has to be calculated, under %s', (_policies, reform) => {
    test('given it is picked in the enlarged chart then its progress and its chart show there, still enlarged', async () => {
      // Given
      answerVariations({});
      const { show } = renderWithModel(varyingEarningsOnApiV2(reform));

      // When
      await pickHouseholdTaxEnlarged();

      // Then
      expect(
        enlargedChart().getByText('Calculating the household across earnings')
      ).toBeInTheDocument();
      expect(
        enlargedChart().getByRole('button', { name: 'Variable: Household tax' })
      ).toBeInTheDocument();
      expect(enlargedChart().queryByRole('button', { name: /Download/ })).not.toBeInTheDocument();

      // When
      answerVariations({ data: acrossEarnings('household_tax', [0, 100]) });
      show(varyingEarningsOnApiV2(reform));

      // Then
      expect(
        enlargedChart().queryByText('Calculating the household across earnings')
      ).not.toBeInTheDocument();
      expect(enlargedChart().getByRole('button', { name: /CSV/ })).toBeInTheDocument();
    });

    test('given its calculation fails then the reason shows in the enlarged chart, under its menu', async () => {
      // Given
      answerVariations({ error: new Error('The simulation service is unavailable.') });
      renderWithModel(varyingEarningsOnApiV2(reform));

      // When
      await pickHouseholdTaxEnlarged();

      // Then
      expect(
        enlargedChart().getByText('The simulation service is unavailable.')
      ).toBeInTheDocument();
      expect(
        enlargedChart().getByRole('button', { name: 'Variable: Household tax' })
      ).toBeInTheDocument();
    });
  });

  test('given a variable picked again while it calculates then its progress goes on', async () => {
    // Given
    const user = userEvent.setup();
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    answerVariations({});
    renderWithModel(varyingEarningsOnApiV2());
    await user.click(screen.getByRole('button', { name: 'Variable: Net income' }));
    await user.click(await screen.findByText('household_tax'));
    expect(progressStarts.at(-1)).toBe(1_000);

    // When
    now.mockReturnValue(9_000);
    await user.click(screen.getByRole('button', { name: 'Variable: Household tax' }));
    await user.click(await screen.findByText('household_tax'));
    now.mockRestore();

    // Then
    expect(progressStarts.at(-1)).toBe(1_000);
  });

  test.each([
    ['one policy', undefined],
    ['a reform', TIPS_VARIATION],
  ])(
    'given a variable with no amounts across earnings under %s then the card keeps its menu',
    (_policies, reformVariation) => {
      renderChart(EarningsVariationSubPage, {
        baselineVariation: TIPS_VARIATION,
        reformVariation,
        selectedVariable: 'household_tax',
      });

      expect(screen.getByText('No variation data available')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Variable: Household tax' })).toBeInTheDocument();
    }
  );

  test('given marginal tax rates beyond what the chart draws then the CSV file has them as calculated', async () => {
    // Given
    renderChart(MarginalTaxRatesSubPage, {
      baselineVariation: acrossEarnings('marginal_tax_rate', [0.25, 5]),
      reformVariation: acrossEarnings('marginal_tax_rate', [0.5, -3]),
    });

    // When
    const [headings, ...rows] = await downloadedRows();

    // Then
    expect(headings).toEqual(['Employment income', 'Baseline', 'Reform', 'Difference']);
    expect(rows[0]).toEqual([0, 0.25, 0.5, 0.25]);
    expect(rows[1].slice(1)).toEqual([5, -3, -8]);
  });

  test('given a rise from nothing then the CSV file gives no relative change for it', async () => {
    // Given
    renderChart(EarningsVariationSubPage, {
      baselineVariation: acrossEarnings('household_net_income', [0, 1000]),
      reformVariation: acrossEarnings('household_net_income', [500, 1500]),
    });

    // When
    const [headings, ...rows] = await downloadedRows();

    // Then
    expect(headings).toEqual([
      'Employment income',
      'Baseline',
      'Reform',
      'Absolute change',
      'Relative change',
    ]);
    expect(rows[0]).toEqual([0, 0, 500, 500, null]);
    expect(rows[1].slice(1)).toEqual([1000, 1500, 500, 0.5]);
  });
});
