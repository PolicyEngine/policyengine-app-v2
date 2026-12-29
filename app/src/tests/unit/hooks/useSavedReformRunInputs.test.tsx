import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import { useSavedReformRunInputs } from '@/hooks/useSavedReformRunInputs';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  EXEMPTION_PATH,
  seedDeductionMetadata,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  EXEMPTION_CURRENT_LAW,
  LARGER_EXEMPTION_AMOUNT,
  LARGER_EXEMPTION_WITH_ELASTICITY,
  LARGER_EXEMPTION_WITH_REMOVED_PARAMETER,
  REMOVED_PARAMETER,
} from '@/tests/fixtures/components/flagship/household/HouseholdRunBoxMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import type { Reform } from '@/types/ingredients/Reform';

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

vi.mock('@/hooks/useV3Parameters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Parameters')>()),
  useEnsureV3Parameters: () => ({
    status: 'ready',
    message: null,
    waiting: false,
    retry: () => undefined,
  }),
}));

function renderInputs(reform: Reform) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ReduxProvider store={store}>
        <CountryProvider value="us">{children}</CountryProvider>
      </ReduxProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useSavedReformRunInputs(reform), { wrapper });
}

describe('useSavedReformRunInputs', () => {
  beforeEach(() => {
    seedDeductionMetadata();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a saved reform then its provisions and dynamics are those of the year', () => {
    // When
    const { result } = renderInputs(LARGER_EXEMPTION_WITH_ELASTICITY);

    // Then: each year against current law in that year, the elasticity apart from the policy
    expect(result.current.inputsIn(2026).provisions).toEqual([
      expect.objectContaining({
        path: EXEMPTION_PATH,
        baselineValue: EXEMPTION_CURRENT_LAW[2026],
        value: LARGER_EXEMPTION_AMOUNT,
      }),
    ]);
    const in2027 = result.current.inputsIn(2027);
    expect(in2027.provisions).toEqual([
      expect.objectContaining({
        path: EXEMPTION_PATH,
        baselineValue: EXEMPTION_CURRENT_LAW[2027],
        value: LARGER_EXEMPTION_AMOUNT,
      }),
    ]);
    expect(in2027.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
    ]);
    expect(result.current.changesNothingIn(2027)).toBe(false);
    expect(result.current.policy?.parameters.map((parameter) => parameter.name)).toEqual([
      EXEMPTION_PATH,
    ]);
    // The policy check lists the elasticity as missing; as a dynamic it is not.
    expect(result.current.missingParameters).toEqual([]);
  });

  test('given a reform that sets parameters the model no longer has then they are named', () => {
    // When
    const { result } = renderInputs(LARGER_EXEMPTION_WITH_REMOVED_PARAMETER);

    // Then
    expect(result.current.missingParameters).toEqual([REMOVED_PARAMETER]);
  });
});
