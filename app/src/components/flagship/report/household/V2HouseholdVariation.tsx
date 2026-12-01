import { useMemo, useState, type ReactNode } from 'react';
import HouseholdVariationPage from '@/components/flagship/report/household/HouseholdVariationPage';
import { ErrorState } from '@/components/flagship/states';
import { useV2HouseholdVariation } from '@/hooks/useV2HouseholdVariation';
import { HOUSEHOLD_VARIATION_VARIABLES } from '@/libs/flagship/householdTabVariables';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { Simulation } from '@/types/ingredients/Simulation';
import { getHeadOfHouseholdPersonName } from '@/utils/householdHead';
import type { HouseholdBreakdownSource } from './HouseholdBreakdowns';

/**
 * The earnings variation or the marginal tax rates of a v3 household on
 * API v1's `/v2/` routes. The household the run stored is calculated
 * across its head's earnings under each policy, through
 * `/v2/household-calculations`, and the v2 page is given those
 * calculations, so it sends nothing itself and needs no policy's
 * parameters. Both pages read the same two calculations, with the
 * variables the charts read (HOUSEHOLD_VARIATION_VARIABLES), which the
 * Household tab starts in the background once the household is stored.
 *
 * Varying earnings offers every variable the model calculates, and the
 * variable it charts is held here. A picked variable the variation lacks
 * is calculated across earnings under each policy when picked, with its
 * own progress from then; the household's own inputs, which every
 * calculation keeps, need none.
 */
export default function V2HouseholdVariation({
  view,
  source,
  baseline,
  reform,
  simulations,
  renderLoading,
}: {
  view: 'earnings-variation' | 'marginal-tax-rates';
  source: HouseholdBreakdownSource;
  baseline: HouseholdCalculationOutput;
  reform: HouseholdCalculationOutput | null;
  simulations: Simulation[];
  /** The variation's progress; `pickedAt` for a picked variable's own calculation. */
  renderLoading: (pickedAt?: number) => ReactNode;
}) {
  const { countryId, year, householdId } = source;
  // The person the v2 pages focus on, as they find them.
  const personName = useMemo(() => getHeadOfHouseholdPersonName(baseline, year), [baseline, year]);
  // The variable Varying earnings charts, once the reader picks one, and when.
  const [picked, setPicked] = useState<{ variable: string; at: number } | null>(null);
  const calculatedOnPick =
    view === 'earnings-variation' &&
    picked !== null &&
    !HOUSEHOLD_VARIATION_VARIABLES.includes(picked.variable) &&
    !source.householdInputs?.includes(picked.variable)
      ? picked
      : null;
  const variables = calculatedOnPick
    ? [...HOUSEHOLD_VARIATION_VARIABLES, calculatedOnPick.variable]
    : HOUSEHOLD_VARIATION_VARIABLES;
  const baselineVariation = useV2HouseholdVariation({
    countryId,
    year,
    householdId,
    policyId: source.baselinePolicyId,
    personName,
    variables,
    enabled: true,
  });
  const reformVariation = useV2HouseholdVariation({
    countryId,
    year,
    householdId,
    policyId: source.reformPolicyId,
    personName,
    variables,
    enabled: !!reform,
  });

  const failedRole = baselineVariation.error
    ? 'baseline'
    : reform && reformVariation.error
      ? 'reform'
      : null;
  if (failedRole) {
    const failedQuery = failedRole === 'baseline' ? baselineVariation : reformVariation;
    return (
      <ErrorState
        compact
        title={`Could not calculate the ${failedRole} across earnings`}
        description={failedQuery.error?.message}
        onRetry={() => failedQuery.refetch()}
      />
    );
  }
  if (!baselineVariation.data || (reform && !reformVariation.data)) {
    return <>{renderLoading(calculatedOnPick?.at)}</>;
  }

  return (
    <HouseholdVariationPage
      view={view}
      householdInputs={source.householdInputs}
      baseline={baseline}
      reform={reform}
      simulations={simulations}
      baselineVariation={baselineVariation.data}
      reformVariation={reform ? (reformVariation.data ?? null) : null}
      offerUncalculatedVariables
      selectedVariable={picked?.variable}
      onSelectedVariableChange={(variable) => setPicked({ variable, at: Date.now() })}
    />
  );
}
