import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import EarningsVariationSubPage from '@/components/flagship/report/household/EarningsVariationSubPage';
import MarginalTaxRatesSubPage from '@/components/flagship/report/household/MarginalTaxRatesSubPage';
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

function renderChart(
  Chart: SubPage,
  variations: {
    baselineVariation: HouseholdCalculationOutput;
    reformVariation?: HouseholdCalculationOutput;
  }
) {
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
  render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient()}>
        <Chart
          baseline={TIPS_POINT_OUTPUT}
          reform={variations.reformVariation ? TIPS_POINT_OUTPUT : null}
          simulations={[]}
          {...variations}
        />
      </QueryClientProvider>
    </Provider>
  );
}

/** The rows of the CSV file that the chart's button downloads. */
async function downloadedRows(): Promise<unknown[][]> {
  await userEvent.setup().click(screen.getByRole('button', { name: /CSV/ }));
  expect(mockDownloadCsv).toHaveBeenCalledTimes(1);
  return mockDownloadCsv.mock.calls[0][0];
}

describe("the household's charts across earnings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
  });

  test('given a variable picked in the enlarged chart then it is charted there, still enlarged', async () => {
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
