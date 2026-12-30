import type { ReactNode } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { Provider } from 'react-redux';
import { describe, expect, test, vi } from 'vitest';
import BaselineAndReformChart from '@/components/flagship/report/household/BaselineAndReformChart';
import BaselineOnlyChart from '@/components/flagship/report/household/BaselineOnlyChart';
import EarningsVariationSubPage from '@/components/flagship/report/household/EarningsVariationSubPage';
import metadataReducer from '@/reducers/metadataReducer';
import { REPORT_YEAR } from '@/tests/fixtures/libs/flagship/householdReportMocks';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';

vi.mock('@/hooks/useReportYear', () => ({ useReportYear: () => REPORT_YEAR }));

/** The model's metadata for a tax unit's income beside the variables the charts always read. */
const TAX_UNIT_METADATA_VARIABLES = {
  employment_income: {
    entity: 'person',
    label: 'Employment income',
    unit: 'currency-USD',
    valueType: 'float',
    isInputVariable: false,
  },
  household_net_income: {
    entity: 'household',
    label: 'Net income',
    unit: 'currency-USD',
    valueType: 'float',
    isInputVariable: false,
  },
  adjusted_gross_income: {
    entity: 'tax_unit',
    label: 'Adjusted gross income',
    unit: 'currency-USD',
    valueType: 'float',
    isInputVariable: false,
  },
};

const TAX_UNIT_ENTITIES = {
  person: { plural: 'people' },
  household: { plural: 'households' },
  tax_unit: { plural: 'tax_units' },
};

/**
 * A US household calculated as API v1 and API v2 answer it: its groups
 * under API v1's names ("tax_units"), not the app's ("taxUnits"). Each
 * value is one number, or one per point across earnings.
 */
function calculatedHousehold(
  earnings: number | number[],
  netIncome: number | number[],
  adjustedGrossIncome: number | number[]
): HouseholdCalculationOutput {
  return {
    countryId: 'us',
    householdData: {
      people: {
        you: {
          age: { [REPORT_YEAR]: 30 },
          employment_income: { [REPORT_YEAR]: earnings },
        },
      },
      households: {
        'your household': {
          members: ['you'],
          household_net_income: { [REPORT_YEAR]: netIncome },
        },
      },
      tax_units: {
        'your tax unit': {
          members: ['you'],
          adjusted_gross_income: { [REPORT_YEAR]: adjustedGrossIncome },
        },
      },
    },
  } as unknown as HouseholdCalculationOutput;
}

const POINT = calculatedHousehold(10000, 12000, 12000);
const VARIATION = calculatedHousehold(
  [0, 10000, 20000],
  [2000, 12000, 21000],
  [2000, 12000, 22000]
);
const REFORM_VARIATION = calculatedHousehold(
  [0, 10000, 20000],
  [2500, 12500, 21500],
  [2000, 12000, 22000]
);

function renderWithMetadata(children: ReactNode) {
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentCountry: 'us',
        version: 'test-model',
        variables: TAX_UNIT_METADATA_VARIABLES as any,
        entities: TAX_UNIT_ENTITIES as any,
      },
    },
  });
  render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    </Provider>
  );
}

describe('Earnings variation of a tax unit variable under the group name the API answers with', () => {
  test('given a baseline variation holding it then the baseline chart charts it', () => {
    renderWithMetadata(
      <BaselineOnlyChart
        baseline={POINT}
        baselineVariation={VARIATION}
        variableName="adjusted_gross_income"
        year={REPORT_YEAR}
      />
    );

    expect(screen.queryByText('No variation data available')).toBeNull();
  });

  test('given baseline and reform variations holding it then the comparison chart charts it', () => {
    renderWithMetadata(
      <BaselineAndReformChart
        baseline={POINT}
        baselineVariation={VARIATION}
        reform={POINT}
        reformVariation={REFORM_VARIATION}
        variableName="adjusted_gross_income"
        year={REPORT_YEAR}
      />
    );

    expect(screen.queryByText('No variation data available')).toBeNull();
  });

  test('given a variation holding it then Varying earnings offers it, as it offers net income', async () => {
    // Given
    renderWithMetadata(
      <EarningsVariationSubPage
        baseline={POINT}
        reform={null}
        simulations={[]}
        baselineVariation={VARIATION}
      />
    );

    // When
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Variable: Net income' }));
    const offered = screen.getAllByRole('button').map((button) => button.textContent ?? '');

    // Then
    expect(offered.some((text) => text.includes('Adjusted gross income'))).toBe(true);
  });
});
