import { useMemo, useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import HouseholdVariationPage from '@/components/flagship/report/household/HouseholdVariationPage';
import { ErrorState } from '@/components/flagship/states';
import { Button } from '@/components/ui';
import { useV2HouseholdVariation } from '@/hooks/useV2HouseholdVariation';
import { HOUSEHOLD_VARIATION_VARIABLES } from '@/libs/flagship/householdTabVariables';
import type { RootState } from '@/store';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { Simulation } from '@/types/ingredients/Simulation';
import { getHeadOfHouseholdPersonName } from '@/utils/householdHead';
import type { HouseholdBreakdownSource, VariationProgress } from './HouseholdBreakdowns';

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
 * Varying earnings offers every amount the model calculates, and the
 * variable it charts is held here. A picked variable the variation lacks
 * is calculated across earnings under each policy when picked, with its
 * own progress from then, and carries on while Marginal tax rates shows;
 * the household's own inputs, which every calculation keeps, need none. A
 * failed one is named, and Varying earnings can go back to net income.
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
  /** The variation's progress: from a retry or a pick, when it started from one. */
  renderLoading: (progress?: VariationProgress) => ReactNode;
}) {
  const { countryId, year, householdId } = source;
  const variableMetadata = useSelector((state: RootState) => state.metadata.variables);
  // The person the v2 pages focus on, as they find them.
  const personName = useMemo(() => getHeadOfHouseholdPersonName(baseline, year), [baseline, year]);
  // The variable Varying earnings charts, once the reader picks one, and when.
  const [picked, setPicked] = useState<{ variable: string; at: number } | null>(null);
  const pickVariable = (variable: string) => setPicked({ variable, at: Date.now() });
  // When the shared calculations were last started again (Try again), if they were.
  const [sharedRetriedAt, setSharedRetriedAt] = useState<number | null>(null);
  // A pick the shared calculations lack has calculations of its own, kept
  // while either page shows.
  const calculatedOnPick =
    picked !== null &&
    !HOUSEHOLD_VARIATION_VARIABLES.includes(picked.variable) &&
    !source.householdInputs?.includes(picked.variable)
      ? picked
      : null;
  const pickedVariables = calculatedOnPick
    ? [...HOUSEHOLD_VARIATION_VARIABLES, calculatedOnPick.variable]
    : HOUSEHOLD_VARIATION_VARIABLES;
  const shared = { countryId, year, householdId, personName };
  const baselineVariation = useV2HouseholdVariation({
    ...shared,
    policyId: source.baselinePolicyId,
    variables: HOUSEHOLD_VARIATION_VARIABLES,
    enabled: true,
  });
  const reformVariation = useV2HouseholdVariation({
    ...shared,
    policyId: source.reformPolicyId,
    variables: HOUSEHOLD_VARIATION_VARIABLES,
    enabled: !!reform,
  });
  // A pick the model API v2 runs lacks is refused, not calculated without it.
  const unknownVariables = calculatedOnPick ? 'refuse' : undefined;
  const pickedBaselineVariation = useV2HouseholdVariation({
    ...shared,
    policyId: source.baselinePolicyId,
    variables: pickedVariables,
    unknownVariables,
    enabled: !!calculatedOnPick,
  });
  const pickedReformVariation = useV2HouseholdVariation({
    ...shared,
    policyId: source.reformPolicyId,
    variables: pickedVariables,
    unknownVariables,
    enabled: !!calculatedOnPick && !!reform,
  });
  // Varying earnings shows the pick's calculations; Marginal tax rates the shared ones.
  const shownPick = view === 'earnings-variation' ? calculatedOnPick : null;
  const shownBaseline = shownPick ? pickedBaselineVariation : baselineVariation;
  const shownReform = shownPick ? pickedReformVariation : reformVariation;

  // Try again calculates every side that failed, at once.
  const failedQueries = (reform ? [shownBaseline, shownReform] : [shownBaseline]).filter(
    (query) => query.error
  );
  const retryFailed = () => Promise.all(failedQueries.map((query) => query.refetch()));
  const [failedQuery] = failedQueries;
  if (failedQuery && shownPick) {
    const label = variableMetadata[shownPick.variable]?.label ?? shownPick.variable;
    return (
      <ErrorState
        compact
        title={`Could not calculate ${label} across earnings`}
        description={failedQuery.error?.message}
        onRetry={() => {
          // The calculations start again, and their progress with them.
          pickVariable(shownPick.variable);
          return retryFailed();
        }}
        actions={
          <Button variant="outline" onClick={() => pickVariable('household_net_income')}>
            Chart net income instead
          </Button>
        }
      />
    );
  }
  if (failedQuery) {
    const failedRoles =
      failedQueries.length > 1
        ? 'the baseline and the reform'
        : failedQuery === shownBaseline
          ? 'the baseline'
          : 'the reform';
    return (
      <ErrorState
        compact
        title={`Could not calculate ${failedRoles} across earnings`}
        description={failedQuery.error?.message}
        onRetry={() => {
          // The calculations start again, and their progress with them.
          setSharedRetriedAt(Date.now());
          return retryFailed();
        }}
      />
    );
  }
  if (!shownBaseline.data || (reform && !shownReform.data)) {
    return (
      <>
        {shownPick
          ? renderLoading({ startedAt: shownPick.at, forOneView: true })
          : renderLoading({ startedAt: sharedRetriedAt ?? undefined })}
      </>
    );
  }

  return (
    <HouseholdVariationPage
      view={view}
      householdInputs={source.householdInputs}
      baseline={baseline}
      reform={reform}
      simulations={simulations}
      baselineVariation={shownBaseline.data}
      reformVariation={reform ? (shownReform.data ?? null) : null}
      offerUncalculatedVariables
      selectedVariable={picked?.variable}
      onSelectedVariableChange={pickVariable}
    />
  );
}
