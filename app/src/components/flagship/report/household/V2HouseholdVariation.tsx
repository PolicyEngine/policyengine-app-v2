import { useMemo, useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { V2HouseholdRunCalculationFailedError } from '@/api/v2HouseholdRunCalculations';
import { isV2ApiError } from '@/api/v2UserClient';
import HouseholdVariationPage from '@/components/flagship/report/household/HouseholdVariationPage';
import { ErrorState } from '@/components/flagship/states';
import { Button } from '@/components/ui';
import { useV2HouseholdRunVariation } from '@/hooks/useV2HouseholdVariation';
import {
  HOUSEHOLD_VARIATION_VARIABLES,
  MARGINAL_TAX_RATE_AT_EARNINGS,
} from '@/libs/flagship/householdTabVariables';
import type { RootState } from '@/store';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { Simulation } from '@/types/ingredients/Simulation';
import { getHeadOfHouseholdPersonName } from '@/utils/householdHead';
import type { HouseholdBreakdownSource, VariationProgress } from './HouseholdBreakdowns';
import { useHouseholdResultSwitch, USUAL_EARNINGS_VARIABLE } from './householdResultSwitches';

/**
 * The earnings variation or the marginal tax rates of an app v3 household
 * on API v2. The household report's run is calculated across its head's
 * earnings, both sides at once, as a stored extra calculation of the run
 * (useV2HouseholdRunVariation), and the v2 page is given those
 * calculations, so it sends nothing itself and needs no policy's
 * parameters. Both pages read the same calculation, with the variables the
 * charts read (HOUSEHOLD_VARIATION_VARIABLES), which the Household tab
 * starts in the background once the report is created.
 *
 * Varying earnings offers every amount the model calculates, and the
 * variable it charts is held here, or by the report's result (which
 * "Share" posts it from). A picked variable the variation lacks
 * is calculated across earnings when picked, with its own progress from
 * then, and carries on while Marginal tax rates shows; the household's own
 * inputs, which every calculation keeps, need none. A failure names the
 * side that failed (both when it names none), and Varying earnings can go
 * back to net income.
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
  const [picked, setPicked] = useHouseholdResultSwitch('earningsVariable', null);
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
  const shared = { countryId, year, householdId, report: source.report, personName };
  const variation = useV2HouseholdRunVariation({
    ...shared,
    variables: HOUSEHOLD_VARIATION_VARIABLES,
    enabled: true,
  });
  // A picked variable the model lacks is refused, so the page names it,
  // rather than calculated without it.
  const pickedVariation = useV2HouseholdRunVariation({
    ...shared,
    variables: pickedVariables,
    unknownVariables: 'refuse',
    enabled: !!calculatedOnPick,
  });
  // Marginal tax rates also marks each side's rate at the household's own
  // earnings: a calculation of its own, as the report's run leaves it out.
  const ownRate = useV2HouseholdRunVariation({
    ...shared,
    variables: MARGINAL_TAX_RATE_AT_EARNINGS,
    acrossEarnings: false,
    enabled: view === 'marginal-tax-rates',
  });
  // Varying earnings shows the pick's calculation; Marginal tax rates the shared one.
  const shownPick = view === 'earnings-variation' ? calculatedOnPick : null;
  const shown = shownPick ? pickedVariation : variation;
  const shownOwnRate = view === 'marginal-tax-rates' ? ownRate : null;

  // Try again calculates everything that failed again, both sides at once.
  const failedQueries = [shown, shownOwnRate].filter((query) => !!query?.error);
  const failedQuery = failedQueries[0] ?? null;
  const retryFailed = () => Promise.all(failedQueries.map((query) => query?.refetch()));
  // A run on older versions than the current ones gets no extra
  // calculation: only re-running the report can show this chart.
  if (failedQuery && isV2ApiError(failedQuery.error, 409)) {
    return (
      <ErrorState
        compact
        title="Re-run this report to see this chart"
        description={failedQuery.error?.message}
      />
    );
  }
  if (failedQuery && shownPick) {
    const label = variableMetadata[shownPick.variable]?.label ?? shownPick.variable;
    return (
      <ErrorState
        compact
        title={`Could not calculate ${label} across earnings`}
        description={failedQuery.error?.message}
        onRetry={() => {
          // The calculation starts again, and its progress with it.
          pickVariable(shownPick.variable);
          return retryFailed();
        }}
        actions={
          <Button variant="outline" onClick={() => pickVariable(USUAL_EARNINGS_VARIABLE)}>
            Chart net income instead
          </Button>
        }
      />
    );
  }
  if (failedQuery && failedQuery === shownOwnRate) {
    return (
      <ErrorState
        compact
        title="Could not calculate the household's own marginal tax rate"
        description={failedQuery.error?.message}
        onRetry={() => {
          setSharedRetriedAt(Date.now());
          return retryFailed();
        }}
      />
    );
  }
  if (failedQuery) {
    const failedSide =
      failedQuery.error instanceof V2HouseholdRunCalculationFailedError
        ? failedQuery.error.side
        : null;
    const failedRoles =
      failedSide === 'baseline'
        ? 'the baseline'
        : failedSide === 'reform'
          ? 'the reform'
          : reform
            ? 'the baseline and the reform'
            : 'the baseline';
    return (
      <ErrorState
        compact
        title={`Could not calculate ${failedRoles} across earnings`}
        description={failedQuery.error?.message}
        onRetry={() => {
          // The calculation starts again, and its progress with it.
          setSharedRetriedAt(Date.now());
          return retryFailed();
        }}
      />
    );
  }
  if (
    !shown.data ||
    (reform && !shown.data.reform) ||
    (shownOwnRate && (!shownOwnRate.data || (reform && !shownOwnRate.data.reform)))
  ) {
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
      baseline={shownOwnRate?.data?.baseline ?? baseline}
      reform={reform ? (shownOwnRate?.data?.reform ?? reform) : null}
      simulations={simulations}
      baselineVariation={shown.data.baseline}
      reformVariation={reform ? shown.data.reform : null}
      offerUncalculatedVariables
      selectedVariable={picked?.variable}
      onSelectedVariableChange={pickVariable}
    />
  );
}
