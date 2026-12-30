import { useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { PolicyAdapter } from '@/adapters/PolicyAdapter';
import HouseholdVariationPage from '@/components/flagship/report/household/HouseholdVariationPage';
import ReportChartCard from '@/components/flagship/report/ReportChartCard';
import RunProgress from '@/components/flagship/report/RunProgress';
import { ErrorState } from '@/components/flagship/states';
import HouseholdBreakdown from '@/components/household/HouseholdBreakdown';
import { Spinner, Text } from '@/components/ui';
import { useReportCalculationRoutes } from '@/contexts/ReportCalculationRoutesContext';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { ReportYearProvider } from '@/contexts/ReportYearContext';
import { colors, spacing, typography } from '@/designTokens';
import { useFlagshipHouseholdPolicies } from '@/hooks/useFlagshipHousehold';
import { useHouseholdVariation } from '@/hooks/useHouseholdVariation';
import { useV2HouseholdRunVariation } from '@/hooks/useV2HouseholdVariation';
import type { CountryId } from '@/libs/countries';
import { HOUSEHOLD_VARIATION_VARIABLES } from '@/libs/flagship/householdTabVariables';
import type { V2HouseholdReportRun } from '@/libs/flagship/v2HouseholdRun';
import { normalizeHouseholdGroupAppKey } from '@/models/household/schema';
import type { RootState } from '@/store';
import type {
  HouseholdCalculationData,
  HouseholdCalculationOutput,
} from '@/types/calculation/household';
import type { Simulation } from '@/types/ingredients/Simulation';
import type { HouseholdOutputTab } from '@/utils/analytics';
import { getHeadOfHouseholdPersonName } from '@/utils/householdHead';
import V2HouseholdVariation from './V2HouseholdVariation';

/** The v2 household outputs a v3 household result offers, after its own summary. */
export const HOUSEHOLD_BREAKDOWN_VIEWS = [
  { value: 'net-income', label: 'Net income' },
  { value: 'earnings-variation', label: 'Varying earnings' },
  { value: 'marginal-tax-rates', label: 'Marginal tax rates' },
] as const;

export type HouseholdBreakdownView = (typeof HOUSEHOLD_BREAKDOWN_VIEWS)[number]['value'];

/** Each view as analytics names it. */
export const HOUSEHOLD_BREAKDOWN_ANALYTICS_NAMES: Record<
  HouseholdBreakdownView,
  HouseholdOutputTab
> = {
  'net-income': 'net_income',
  'earnings-variation': 'varying_earnings',
  'marginal-tax-rates': 'marginal_tax_rates',
};

/**
 * A variation calculates the household across a range of earnings under
 * each policy: like a household run, a few minutes on the API today.
 */
const VARIATION_EXPECTED_MS = 3 * 60 * 1000;

/** How a variation's progress is shown. */
export interface VariationProgress {
  /** When the calculation shown started, if not when the caller started the variation. */
  startedAt?: number;
}

/** What the v2 breakdowns read: the household run, its policies and its year. */
export interface HouseholdBreakdownSource {
  countryId: string;
  year: string;
  /** The household's id in the API, as created for the run. */
  householdId: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** The household calculated under each policy. */
  baseline: HouseholdCalculationData;
  reform: HouseholdCalculationData;
  /** Whether the reform raises the household's net income: the breakdown's accent. */
  gains: boolean;
  /**
   * The household's own amount inputs, which the earnings variation offers
   * beside its calculated variables (issue #1096); none unless given.
   */
  householdInputs?: string[];
  /**
   * On API v2, the household report and run the result is: the variations
   * are stored extra calculations of that run.
   */
  report?: V2HouseholdReportRun;
}

/**
 * The household as the v2 outputs read it: the API names its groups in
 * snake case ("tax_units"), the v2 readers by the app's keys ("taxUnits").
 */
export function toAppCalculationData(data: HouseholdCalculationData): HouseholdCalculationData {
  return Object.fromEntries(
    Object.entries(data as unknown as Record<string, unknown>).map(([key, value]) => [
      key === 'people' ? key : (normalizeHouseholdGroupAppKey(key) ?? key),
      value,
    ])
  ) as unknown as HouseholdCalculationData;
}

/** The household run as the v2 outputs hold it: calculation outputs and simulations. */
export function useBreakdownInputs(source: HouseholdBreakdownSource) {
  const { countryId, householdId, baselinePolicyId, reformPolicyId } = source;
  const samePolicy = baselinePolicyId === reformPolicyId;
  const baseline = useMemo<HouseholdCalculationOutput>(
    () => ({
      id: householdId,
      countryId: countryId as HouseholdCalculationOutput['countryId'],
      householdData: toAppCalculationData(source.baseline),
    }),
    [countryId, householdId, source.baseline]
  );
  const reform = useMemo<HouseholdCalculationOutput | null>(
    () =>
      samePolicy
        ? null
        : {
            id: householdId,
            countryId: countryId as HouseholdCalculationOutput['countryId'],
            householdData: toAppCalculationData(source.reform),
          },
    [countryId, householdId, samePolicy, source.reform]
  );
  // The household under each policy, as v2 holds a report's simulations.
  const simulations = useMemo<Simulation[]>(
    () =>
      (samePolicy ? [baselinePolicyId] : [baselinePolicyId, reformPolicyId]).map((policyId) => ({
        countryId: countryId as Simulation['countryId'],
        policyId,
        populationId: householdId,
        populationType: 'household',
        label: null,
        isCreated: true,
      })),
    [baselinePolicyId, countryId, householdId, reformPolicyId, samePolicy]
  );
  const policyIds = useMemo(
    () => simulations.map((simulation) => simulation.policyId!),
    [simulations]
  );
  return { baseline, reform, simulations, policyIds };
}

/** What a household's variation run needs: the stored household, as it was sent. */
export interface HouseholdVariationSource {
  countryId: string;
  year: string;
  /** The household's id in the API, as created for the run. */
  householdId: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** The household's people and groups, as sent to the API. */
  household: HouseholdCalculationData;
  /** On API v2, the household report and run the variation calculates. */
  report?: V2HouseholdReportRun;
}

/**
 * The person a variation varies: the household's head, found as the
 * outputs find it, by the country's groups. Every v3 household has "you",
 * whom the lookup returns first, so the background variation and the
 * charts name the same person and share one calculation.
 */
function variationPersonName(source: HouseholdVariationSource): string | null {
  return getHeadOfHouseholdPersonName(
    {
      countryId: source.countryId as CountryId,
      householdData: toAppCalculationData(source.household),
    },
    source.year
  );
}

/** On API v1: each policy's variation sends the policy's parameters (`/calculate-full`). */
function V1HouseholdVariationKeeper({ source }: { source: HouseholdVariationSource }) {
  const { countryId, year, householdId, baselinePolicyId, reformPolicyId } = source;
  const samePolicy = baselinePolicyId === reformPolicyId;
  const policyIds = useMemo(
    () => (samePolicy ? [baselinePolicyId] : [baselinePolicyId, reformPolicyId]),
    [baselinePolicyId, reformPolicyId, samePolicy]
  );
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const { policies } = useFlagshipHouseholdPolicies({ countryId, policyIds, enabled: true });
  const baselinePolicy = policies.find((policy) => policy.id === baselinePolicyId);
  const reformPolicy = samePolicy
    ? undefined
    : policies.find((policy) => policy.id === reformPolicyId);
  const baselinePolicyData = useMemo(
    () => (baselinePolicy ? PolicyAdapter.toCreationPayload(baselinePolicy, parameters).data : {}),
    [baselinePolicy, parameters]
  );
  const reformPolicyData = useMemo(
    () => (reformPolicy ? PolicyAdapter.toCreationPayload(reformPolicy, parameters).data : {}),
    [reformPolicy, parameters]
  );
  // The person the outputs vary, as they choose it: the same people under
  // each policy, so the same person for both.
  const personName = useMemo(() => variationPersonName(source), [source]);
  useHouseholdVariation({
    householdId,
    policyId: baselinePolicyId,
    policyData: baselinePolicyData,
    year,
    countryId,
    personName,
    enabled: !!baselinePolicy,
  });
  useHouseholdVariation({
    householdId,
    policyId: reformPolicyId,
    policyData: reformPolicyData,
    year,
    countryId,
    personName,
    enabled: !!reformPolicy,
  });
  return null;
}

/**
 * On API v2: the variation is a stored extra calculation of the household
 * report's run, both sides at once, with the variables the charts read; it
 * needs the report's run, so it starts once the report is created.
 */
function V2HouseholdVariationKeeper({ source }: { source: HouseholdVariationSource }) {
  const { countryId, year, householdId, report } = source;
  const personName = useMemo(() => variationPersonName(source), [source]);
  useV2HouseholdRunVariation({
    countryId,
    year,
    householdId,
    report,
    personName,
    variables: HOUSEHOLD_VARIATION_VARIABLES,
    enabled: true,
  });
  return null;
}

/**
 * Runs a household's variation (Varying earnings, Marginal tax rates) in
 * the background, beside its own run: either output then opens on the
 * chart, or on the bar already running. The v2 outputs ask for the same
 * variation (the same query key), so they read this run rather than start
 * one; and while its caller renders it, the run carries on with neither
 * output open. The Household tab's card starts it once the household is
 * stored (on API v2, once its household report is created) and keeps it
 * while another household or tab is open. It shows nothing. The
 * variation is calculated on the API the report's policies are on, as
 * ReportCalculationRoutesContext says: API v1 for an API v1 report, API
 * v2 for an API v2 report.
 */
export function HouseholdVariationKeeper({ source }: { source: HouseholdVariationSource }) {
  return useReportCalculationRoutes() === 'v2' ? (
    <V2HouseholdVariationKeeper source={source} />
  ) : (
    <V1HouseholdVariationKeeper source={source} />
  );
}

/**
 * One v2 household output for a v3 household, with the v2 component
 * itself. The v2 components read the report's year from context and the
 * household and policies as a v2 report holds them (calculation outputs,
 * simulations, policies), so this gives them both.
 */
export default function HouseholdBreakdowns({
  view,
  source,
  variationStartedAt,
  onVariationOpen,
  onVariationRestart,
}: {
  view: HouseholdBreakdownView;
  source: HouseholdBreakdownSource;
  /** When the household's variation run started, if it has. */
  variationStartedAt?: number;
  /** Called when a variation output opens: the run starts, or carries on. */
  onVariationOpen?: () => void;
  /**
   * Called when Try again starts the variation run again, by a page that
   * draws each output on its own, so that both count its progress from then.
   */
  onVariationRestart?: () => void;
}) {
  const { countryId, year } = source;
  const { look } = useContext(ReportLookContext);
  const { baseline, reform, simulations, policyIds } = useBreakdownInputs(source);
  // Only the variation outputs send the policies to a variation run.
  const needsPolicies = view === 'earnings-variation' || view === 'marginal-tax-rates';
  // Both outputs read one variation run, which the caller holds with its
  // start time: told when either opens, so the run starts or carries on.
  useEffect(() => {
    if (needsPolicies) {
      onVariationOpen?.();
    }
  }, [needsPolicies, onVariationOpen]);
  // The API the report's policies are on: an API v1 report's variation
  // sends its policies' changes, so reads them; an API v2 report's variation
  // needs only the policies' IDs.
  const routes = useReportCalculationRoutes();
  const policyQuery = useFlagshipHouseholdPolicies({
    countryId,
    policyIds,
    enabled: view === 'net-income' || routes === 'v1',
    forBreakdown: view === 'net-income',
  });
  // The variation's progress, from when the caller started it. On API v2
  // a calculation started again (Try again) counts from then, and a
  // variable picked on Varying earnings that the variation lacks is
  // calculated on its own, from when it was picked, for that view alone.
  const renderVariationLoading = ({ startedAt }: VariationProgress = {}) => (
    <RunProgress
      key={startedAt ?? variationStartedAt ?? 'variation'}
      title={
        view === 'earnings-variation'
          ? 'Calculating the household across earnings'
          : 'Calculating marginal tax rates across earnings'
      }
      expectedMs={VARIATION_EXPECTED_MS}
      startedAt={startedAt ?? variationStartedAt}
    />
  );

  let content: ReactNode;
  if (needsPolicies && policyQuery.error) {
    content = (
      <ErrorState
        compact
        title="The report's policies could not be loaded"
        description={policyQuery.error.message}
        onRetry={policyQuery.retry}
      />
    );
  } else if (needsPolicies && policyQuery.isLoading) {
    content = (
      <div role="status" style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
        <Spinner size="sm" />
        <Text style={{ margin: 0, fontSize: typography.fontSize.sm }}>
          Loading the report&apos;s policies...
        </Text>
      </div>
    );
  } else if (view === 'net-income') {
    const tree = (
      <HouseholdBreakdown
        partPolicies={
          policyQuery.isLoading || policyQuery.error
            ? undefined
            : {
                baseline: policyQuery.policies.find(({ id }) => id === source.baselinePolicyId),
                reform: policyQuery.policies.find(({ id }) => id === source.reformPolicyId),
              }
        }
        baseline={baseline}
        reform={reform}
        borderColor={source.gains ? colors.primary[700] : colors.text.secondary}
        unchangedShowsValue
      />
    );
    content =
      // A published report's figure has the title, from its own card.
      look === 'article' ? (
        tree
      ) : (
        <ReportChartCard
          title="Net income"
          fullWidth
          contentHeight="own"
          share={{ card: 'household_result', positions: ['net-income'] }}
        >
          {tree}
        </ReportChartCard>
      );
  } else if (routes === 'v2') {
    content = (
      <V2HouseholdVariation
        // A variable picked on Varying earnings belongs to one household under one pair of policies.
        key={`${source.householdId} ${source.baselinePolicyId} ${source.reformPolicyId}`}
        view={view}
        source={source}
        baseline={baseline}
        reform={reform}
        simulations={simulations}
        renderLoading={renderVariationLoading}
        onRestart={onVariationRestart}
      />
    );
  } else {
    content = (
      <HouseholdVariationPage
        view={view}
        householdInputs={source.householdInputs}
        baseline={baseline}
        reform={reform}
        simulations={simulations}
        policies={policyQuery.policies}
        renderLoading={renderVariationLoading}
      />
    );
  }

  return <ReportYearProvider year={year}>{content}</ReportYearProvider>;
}
