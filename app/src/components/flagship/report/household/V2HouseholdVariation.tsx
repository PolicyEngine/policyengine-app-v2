import { useMemo, useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { V2HouseholdRunCalculationFailedError } from '@/api/v2HouseholdRunCalculations';
import { isV2ApiError } from '@/api/v2UserClient';
import HouseholdVariationPage from '@/components/flagship/report/household/HouseholdVariationPage';
import { ErrorState } from '@/components/flagship/states';
import { Button } from '@/components/ui';
import { useSharedChart } from '@/contexts/SharedChartContext';
import {
  useV2HouseholdRunVariation,
  type V2HouseholdRunVariation,
} from '@/hooks/useV2HouseholdVariation';
import {
  HOUSEHOLD_VARIATION_VARIABLES,
  MARGINAL_TAX_RATE_AT_EARNINGS,
} from '@/libs/flagship/householdTabVariables';
import type { RootState } from '@/store';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { Simulation } from '@/types/ingredients/Simulation';
import { getHeadOfHouseholdPersonName } from '@/utils/householdHead';
import type { HouseholdBreakdownSource, VariationProgress } from './HouseholdBreakdowns';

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
 * variable it charts is held here. A picked variable the variation lacks
 * is calculated across earnings when picked, with its own progress from
 * then, and carries on while Marginal tax rates shows; the household's own
 * inputs, which every calculation keeps, need none. Its progress, or why it
 * failed, takes the chart's place in the card, whose menu stays. A failure
 * names the side that failed (both when it names none), and Varying earnings
 * can go back to net income.
 */
export default function V2HouseholdVariation({
  view,
  source,
  baseline,
  reform,
  simulations,
  renderLoading,
  onRestart,
}: {
  view: 'earnings-variation' | 'marginal-tax-rates';
  source: HouseholdBreakdownSource;
  baseline: HouseholdCalculationOutput;
  reform: HouseholdCalculationOutput | null;
  simulations: Simulation[];
  /** The variation's progress: from a retry or a pick, when it started from one. */
  renderLoading: (progress?: VariationProgress) => ReactNode;
  /**
   * Told when Try again starts the shared calculation again, by a page that
   * keeps when it started for both views; without it, this keeps it.
   */
  onRestart?: () => void;
}) {
  const { countryId, year, householdId } = source;
  const variableMetadata = useSelector((state: RootState) => state.metadata.variables);
  // The person the v2 pages focus on, as they find them.
  const personName = useMemo(() => getHeadOfHouseholdPersonName(baseline, year), [baseline, year]);
  // The variable Varying earnings charts, once the reader or the chart's own link picks one, and when.
  const [, , linkedVariable] = useSharedChart('household_result', view).positions;
  const [picked, setPicked] = useState<{ variable: string; at: number } | null>(() =>
    linkedVariable ? { variable: linkedVariable, at: Date.now() } : null
  );
  const startPick = (variable: string) => setPicked({ variable, at: Date.now() });
  // Picking the variable already picked starts nothing, so its progress goes on.
  const pickVariable = (variable: string) => {
    if (variable !== picked?.variable) {
      startPick(variable);
    }
  };
  // When the shared calculations were last started again (Try again), if they were.
  const [sharedRetriedAt, setSharedRetriedAt] = useState<number | null>(null);
  const restartShared = () => (onRestart ? onRestart() : setSharedRetriedAt(Date.now()));
  // A pick the shared calculations lack has calculations of its own, kept
  // while this shows, whichever of the two views it shows.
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
  // The page of the calculations given, or of the shared ones with something
  // else where the chart of the variable picked would be.
  const page = (calculated: V2HouseholdRunVariation, inPlaceOfChart?: ReactNode) => (
    <HouseholdVariationPage
      view={view}
      householdInputs={source.householdInputs}
      baseline={shownOwnRate?.data?.baseline ?? baseline}
      reform={reform ? (shownOwnRate?.data?.reform ?? reform) : null}
      simulations={simulations}
      baselineVariation={calculated.baseline}
      reformVariation={reform ? calculated.reform : null}
      offerUncalculatedVariables
      selectedVariable={picked?.variable}
      onSelectedVariableChange={pickVariable}
      inPlaceOfChart={inPlaceOfChart}
    />
  );
  const inChartsPlace = (content: ReactNode) =>
    shownPick && variation.data && (!reform || variation.data.reform)
      ? page(variation.data, content)
      : content;
  // A run on older versions than the current ones gets no extra
  // calculation: only re-running the report can show this chart.
  if (failedQuery && isV2ApiError(failedQuery.error, 409)) {
    return inChartsPlace(
      <ErrorState
        compact
        title="Re-run this report to see this chart"
        description={failedQuery.error?.message}
      />
    );
  }
  if (failedQuery && shownPick) {
    const label = variableMetadata[shownPick.variable]?.label ?? shownPick.variable;
    return inChartsPlace(
      <ErrorState
        compact
        title={`Could not calculate ${label} across earnings`}
        description={failedQuery.error?.message}
        onRetry={() => {
          // The calculation starts again, and its progress with it.
          startPick(shownPick.variable);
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
  if (failedQuery && failedQuery === shownOwnRate) {
    return (
      <ErrorState
        compact
        title="Could not calculate the household's own marginal tax rate"
        description={failedQuery.error?.message}
        onRetry={() => {
          restartShared();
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
          restartShared();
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
    return inChartsPlace(
      renderLoading({ startedAt: shownPick ? shownPick.at : (sharedRetriedAt ?? undefined) })
    );
  }

  return page(shown.data);
}
