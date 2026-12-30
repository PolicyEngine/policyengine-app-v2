import type { ReactNode } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { Provider } from 'react-redux';
import { describe, expect, test, vi } from 'vitest';
import EarningsVariationSubPage from '@/components/flagship/report/household/EarningsVariationSubPage';
import metadataReducer from '@/reducers/metadataReducer';
import {
  REPORT_YEAR,
  TIPS_POINT_OUTPUT,
  TIPS_VARIATION,
  VARIATION_METADATA_VARIABLES,
} from '@/tests/fixtures/libs/flagship/householdReportMocks';

vi.mock('@/hooks/useReportYear', () => ({ useReportYear: () => REPORT_YEAR }));
// The chart is tested on its own; here only the variable choice, among its controls, matters.
vi.mock('@/components/flagship/report/household/BaselineOnlyChart', () => ({
  default: ({ variablePicker }: { variablePicker?: ReactNode }) => (
    <div>
      {variablePicker}
      <p>Earnings chart</p>
    </div>
  ),
}));

/**
 * The variation's variables, and three the model calculates that the
 * variation lacks: SNAP, an amount, and two that are not numbers.
 */
const METADATA_VARIABLES = {
  ...VARIATION_METADATA_VARIABLES,
  snap: { entity: 'spm_unit', label: 'SNAP', isInputVariable: false, valueType: 'float' },
  is_snap_eligible: {
    entity: 'spm_unit',
    label: 'Eligible for SNAP',
    isInputVariable: false,
    valueType: 'bool',
  },
  filing_status: {
    entity: 'tax_unit',
    label: 'Filing status',
    isInputVariable: false,
    valueType: 'Enum',
  },
};

function renderSubPage(
  options: Partial<
    Pick<
      Parameters<typeof EarningsVariationSubPage>[0],
      'offerUncalculatedVariables' | 'selectedVariable' | 'onSelectedVariableChange'
    >
  > = {}
) {
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: {
      metadata: {
        ...metadataReducer(undefined, { type: 'test/init' }),
        currentCountry: 'us',
        version: 'test-model',
        variables: METADATA_VARIABLES as any,
        entities: {
          person: { plural: 'people' },
          household: { plural: 'households' },
          spm_unit: { plural: 'spm_units' },
        } as any,
      },
    },
  });
  render(
    <Provider store={store}>
      <QueryClientProvider client={new QueryClient()}>
        <EarningsVariationSubPage
          baseline={TIPS_POINT_OUTPUT}
          reform={null}
          simulations={[]}
          baselineVariation={TIPS_VARIATION}
          {...options}
        />
      </QueryClientProvider>
    </Provider>
  );
}

/** Opens the chart's variable menu from its current choice, and lists what it offers. */
async function offeredVariables(currentChoice = 'Net income') {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `Variable: ${currentChoice}` }));
  return screen.getAllByRole('button').map((button) => button.textContent ?? '');
}

describe('EarningsVariationSubPage with variables calculated when picked', () => {
  test('given variables offered before they are calculated then a calculated variable the variation lacks is offered, and inputs still are not', async () => {
    // Given
    renderSubPage({ offerUncalculatedVariables: true });

    // When
    const offered = await offeredVariables();

    // Then
    expect(offered.some((text) => text.includes('SNAP'))).toBe(true);
    expect(offered.some((text) => text.startsWith('Age'))).toBe(false);
  });

  test('given variables offered before they are calculated then yes-or-no and Enum variables, which cannot be charted, are not offered', async () => {
    // Given
    renderSubPage({ offerUncalculatedVariables: true });

    // When
    const offered = await offeredVariables();

    // Then
    expect(offered.some((text) => text.startsWith('Eligible for SNAP'))).toBe(false);
    expect(offered.some((text) => text.startsWith('Filing status'))).toBe(false);
  });

  test('given no such offer then a variable the variation lacks is not offered, as before', async () => {
    // Given
    renderSubPage();

    // When
    const offered = await offeredVariables();

    // Then
    expect(offered.some((text) => text.includes('SNAP'))).toBe(false);
  });

  test('given the charted variable held by the page’s owner then picking another tells the owner', async () => {
    // Given
    const user = userEvent.setup();
    const onSelectedVariableChange = vi.fn();
    renderSubPage({
      offerUncalculatedVariables: true,
      selectedVariable: 'household_net_income',
      onSelectedVariableChange,
    });

    // When
    await user.click(screen.getByRole('button', { name: 'Variable: Net income' }));
    await user.click(screen.getByRole('button', { name: /SNAP/ }));

    // Then
    expect(onSelectedVariableChange).toHaveBeenCalledWith('snap');
  });

  test('given the charted variable held by the page’s owner then the page shows that variable', () => {
    // When
    renderSubPage({ selectedVariable: 'employment_income', onSelectedVariableChange: vi.fn() });

    // Then
    expect(screen.getByRole('button', { name: 'Variable: Employment income' })).toBeInTheDocument();
  });
});
