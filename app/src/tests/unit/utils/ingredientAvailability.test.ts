import { describe, expect, test } from 'vitest';
import { PolicyAdapter } from '@/adapters/PolicyAdapter';
import {
  checkedNonGovPolicy,
  mockParameterMetadata,
} from '@/tests/fixtures/adapters/PolicyAdapterMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import {
  mockPoliciesWithRemovedParameter,
  mockPolicyData,
  selectedSavedPolicy,
} from '@/tests/fixtures/pages/policiesMocks';
import { mixedPopulationReportState } from '@/tests/fixtures/pages/reportBuilder/useReportSubmissionMocks';
import { mockSimulationStateConfigured } from '@/tests/fixtures/pathways/report/views/SimulationViewMocks';
import {
  getHouseholdLoadErrorMessage,
  getPolicyLoadErrorMessage,
  getUserHouseholdAvailability,
  getUserPolicyAvailability,
  hasRequiredSimulationIngredients,
  hasUnavailableSimulationIngredients,
  unavailableIngredientDescription,
} from '@/utils/ingredientAvailability';

const simulation = {
  policy: { id: 'selected-policy', label: 'Selected policy', parameters: [] },
  population: {
    household: { id: 'selected-household' },
    geography: null,
    label: 'Selected household',
    type: 'household',
  },
};

function policyItem(policyId: string, error: Error | null) {
  return {
    association: { policyId },
    policy: error ? undefined : { id: policyId, parameters: [] },
    isLoading: false,
    error,
  };
}

function householdItem(householdId: string, error: Error | null) {
  return {
    association: { householdId },
    household: error ? undefined : { id: householdId },
    isLoading: false,
    error,
  };
}

describe('ingredientAvailability', () => {
  test.each([true, false])(
    'given household baseline is %s when selected populations differ in type then blocks report readiness',
    (householdFirst) => {
      expect(
        hasRequiredSimulationIngredients(mixedPopulationReportState(householdFirst).simulations)
      ).toBe(false);
    }
  );

  test('given manual state contains both population kinds then blocks readiness instead of ignoring a population', () => {
    const state = mixedPopulationReportState(true);
    state.simulations[0].population.geography = state.simulations[1].population.geography;
    expect(hasRequiredSimulationIngredients([state.simulations[0]])).toBe(false);
  });

  test('given a stale population type disagrees with its selected ingredient then blocks readiness', () => {
    const state = mixedPopulationReportState(true);
    state.simulations[0].population.type = 'geography';
    expect(hasRequiredSimulationIngredients([state.simulations[0]])).toBe(false);
  });

  test('given an API-checked non-gov change then the saved policy is selectable', () => {
    const policy = PolicyAdapter.fromMetadata(checkedNonGovPolicy, mockParameterMetadata());

    expect(getUserPolicyAvailability({ ...mockPolicyData[0], policy }).isDisabled).toBe(false);
  });

  test('given pending and removed-parameter policies then only the latter says Unavailable', () => {
    const pending = getUserPolicyAvailability({ ...mockPolicyData[0], policy: undefined });
    const removed = getUserPolicyAvailability(mockPoliciesWithRemovedParameter.data[0]);

    expect(pending.isDisabled).toBe(true);
    expect(unavailableIngredientDescription(pending.errorMessage)).toBe('Failed to load');
    expect(unavailableIngredientDescription(removed.errorMessage)).toBe('Unavailable');
  });

  test('given a loaded policy with a removed parameter then it blocks a simulation using its ID', () => {
    const policies = mockPoliciesWithRemovedParameter.data;
    const selected = { ...mockSimulationStateConfigured, policy: selectedSavedPolicy };

    expect(hasUnavailableSimulationIngredients([selected], policies, [])).toBe(true);
    expect(getPolicyLoadErrorMessage(policies, selected.policy.id)).toContain(REMOVED_US_PARAMETER);
    expect(hasUnavailableSimulationIngredients([mockSimulationStateConfigured], policies, [])).toBe(
      false
    );
  });

  test('blocks a simulation when its selected policy has errored', () => {
    const policies = [policyItem('selected-policy', new Error('Request failed'))];
    const households = [householdItem('selected-household', null)];

    expect(
      hasUnavailableSimulationIngredients([simulation] as any, policies as any, households as any)
    ).toBe(true);
    expect(getPolicyLoadErrorMessage(policies as any, 'selected-policy')).toBe(
      'Error loading this policy'
    );
  });

  test('blocks a simulation when its selected household has errored', () => {
    const policies = [policyItem('selected-policy', null)];
    const households = [householdItem('selected-household', new Error('Request failed'))];

    expect(
      hasUnavailableSimulationIngredients([simulation] as any, policies as any, households as any)
    ).toBe(true);
    expect(getHouseholdLoadErrorMessage(households as any, 'selected-household')).toBe(
      'Error loading this population'
    );
  });

  test('does not block a simulation for an unrelated catalog error', () => {
    const policies = [policyItem('other-policy', new Error('Request failed'))];
    const households = [householdItem('selected-household', null)];

    expect(
      hasUnavailableSimulationIngredients([simulation] as any, policies as any, households as any)
    ).toBe(false);
  });

  test('returns one shared presentation for policy and household errors', () => {
    const policy = policyItem('selected-policy', new Error('Request failed'));
    const household = householdItem('selected-household', new Error('Request failed'));

    expect(getUserPolicyAvailability(policy as any)).toEqual({
      isDisabled: true,
      errorMessage: 'Error loading this policy',
    });
    expect(getUserHouseholdAvailability(household as any)).toEqual({
      isDisabled: true,
      errorMessage: 'Error loading this population',
    });
  });

  test('requires at least one fully configured simulation', () => {
    expect(hasRequiredSimulationIngredients([])).toBe(false);
    expect(hasRequiredSimulationIngredients([simulation] as any)).toBe(true);
    expect(
      hasRequiredSimulationIngredients([
        {
          ...simulation,
          policy: { ...simulation.policy, id: undefined },
        },
      ] as any)
    ).toBe(false);
    expect(
      hasRequiredSimulationIngredients([
        {
          ...simulation,
          population: {
            ...simulation.population,
            household: null,
            geography: { id: 'us', geographyId: '' },
            type: 'geography',
          },
        },
      ] as any)
    ).toBe(false);
  });
});
