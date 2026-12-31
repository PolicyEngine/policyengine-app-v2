import { useContext, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { IconCheck, IconChevronDown, IconSearch } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import { PolicyAdapter } from '@/adapters/PolicyAdapter';
import HouseholdVariationError from '@/components/household/HouseholdVariationError';
import SPMMethodologyFootnote from '@/components/household/SPMMethodologyFootnote';
import {
  Button,
  Group,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
  Stack,
  Text,
} from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useHouseholdVariation } from '@/hooks/useHouseholdVariation';
import { useReportYear } from '@/hooks/useReportYear';
import type { RootState } from '@/store';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import type { Policy } from '@/types/ingredients/Policy';
import type { Simulation } from '@/types/ingredients/Simulation';
import type { UserPolicy } from '@/types/ingredients/UserPolicy';
import { getHeadOfHouseholdPersonName } from '@/utils/householdHead';
import { getValueFromHousehold } from '@/utils/householdValues';
import type { EarningsAxis } from '@/utils/householdVariationAxes';
import { capitalizeFirst } from '@/utils/parameterLabels';
import { normalizeVariableValueType } from '@/utils/variableMetadata';
import BaselineAndReformChart from './BaselineAndReformChart';
import BaselineOnlyChart from './BaselineOnlyChart';

interface Props {
  baseline: HouseholdCalculationOutput;
  reform: HouseholdCalculationOutput | null;
  simulations: Simulation[];
  policies?: Policy[];
  userPolicies?: UserPolicy[];
  households?: HouseholdCalculationOutput[];
  baselineVariation?: HouseholdCalculationOutput | null;
  reformVariation?: HouseholdCalculationOutput | null;
  /** What shows while the variation calculates; a spinner and a line by default. */
  renderLoading?: () => ReactNode;
  /**
   * Inputs the household itself sets, offered beside the calculated
   * variables (issue #1096): tip income, for a household with tips. Other
   * inputs stay out.
   */
  alsoOfferInputs?: string[];
  /** Leave out the SPM methodology footnote under the chart; shown by default. */
  hideSpmFootnote?: boolean;
  /** Tidy the chart's legend and axis title (the v3 report); the v2 report keeps its own. */
  tidyChart?: boolean;
  /**
   * Offer every amount the model calculates, not only the variables the
   * variation holds, for a variation calculated for a few variables (app v3
   * on API v2): the owner calculates a variable when it is picked.
   */
  offerUncalculatedVariables?: boolean;
  /** The variable charted, when the page's owner holds it; the page holds its own otherwise. */
  selectedVariable?: string;
  /** Called with the variable a reader picks. */
  onSelectedVariableChange?: (variable: string) => void;
  /**
   * What the card shows where its chart would be, while the owner calculates
   * the variable picked or could not: the card, its menu and the enlarged
   * chart stay as the reader left them.
   */
  inPlaceOfChart?: ReactNode;
  /** The earnings that a stored calculation varied; the app's own axis without one. */
  earningsAxis?: EarningsAxis | null;
}

interface VariableOption {
  value: string;
  label: string;
}

/**
 * The menu of the variable charted, with its search. It holds whether it is
 * open and what is searched, because the chart's card draws it twice while
 * the chart is enlarged: in the card, and in the dialog over it.
 */
export function VariablePicker({
  options,
  selected,
  onSelect,
}: {
  options: VariableOption[];
  selected: VariableOption;
  onSelect: (value: string) => void;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery.trim().toLowerCase());
  const visibleVariableOptions = useMemo(() => {
    if (!deferredSearchQuery) {
      return [
        selected,
        ...options.filter((option) => option.value !== selected.value).slice(0, 49),
      ];
    }

    return options
      .filter((option) => {
        const normalizedLabel = option.label.toLowerCase();
        const normalizedValue = option.value.toLowerCase();
        return (
          normalizedLabel.includes(deferredSearchQuery) ||
          normalizedValue.includes(deferredSearchQuery)
        );
      })
      .slice(0, 50);
  }, [deferredSearchQuery, selected, options]);
  const totalMatchingVariableCount = useMemo(() => {
    if (!deferredSearchQuery) {
      return options.length;
    }

    return options.filter((option) => {
      const normalizedLabel = option.label.toLowerCase();
      const normalizedValue = option.value.toLowerCase();
      return (
        normalizedLabel.includes(deferredSearchQuery) ||
        normalizedValue.includes(deferredSearchQuery)
      );
    }).length;
  }, [deferredSearchQuery, options]);
  const resultSummary = deferredSearchQuery
    ? `Showing ${visibleVariableOptions.length} of ${totalMatchingVariableCount} matching variables`
    : `Showing the current selection plus ${Math.max(0, visibleVariableOptions.length - 1)} more variables`;

  const selectVariable = (value: string) => {
    onSelect(value);
    setSearchQuery('');
    setSearchOpen(false);
  };

  return (
    // Modal, so that in the enlarged chart's dialog too its search has the
    // keyboard and its list scrolls: the dialog keeps both to itself otherwise.
    <Popover
      modal
      open={searchOpen}
      onOpenChange={(nextOpen) => {
        setSearchOpen(nextOpen);
        if (!nextOpen) {
          setSearchQuery('');
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Variable: ${selected.label}`}
          className="tw:justify-between tw:font-normal tw:min-w-0"
          style={{ width: 'min(100%, 320px)' }}
        >
          <span className="tw:truncate">{selected.label}</span>
          <IconChevronDown size={16} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="tw:p-0"
        style={{ width: 'var(--radix-popover-trigger-width)' }}
        align="start"
      >
        <div className="tw:p-sm tw:border-b tw:border-gray-200">
          <div className="tw:relative">
            <IconSearch
              size={14}
              className="tw:absolute tw:left-2.5 tw:top-1/2 tw:-translate-y-1/2"
              color={colors.gray[400]}
            />
            <Input
              placeholder="Search variables..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="tw:pl-8 tw:h-8"
              style={{ fontSize: typography.fontSize.sm }}
            />
          </div>
          <Text className="tw:text-xs tw:mt-xs" style={{ color: colors.text.secondary }}>
            {resultSummary}
          </Text>
        </div>
        <div className="tw:max-h-[280px] tw:overflow-y-auto">
          {visibleVariableOptions.length > 0 ? (
            visibleVariableOptions.map((option) => {
              const isSelected = option.value === selected.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => selectVariable(option.value)}
                  className="tw:w-full tw:flex tw:items-start tw:justify-between tw:gap-sm tw:px-sm tw:py-sm tw:text-left tw:border-none tw:bg-transparent tw:hover:bg-gray-50"
                >
                  <div className="tw:min-w-0">
                    <Text className="tw:text-sm tw:truncate">{option.label}</Text>
                    <Text
                      className="tw:text-xs tw:truncate"
                      style={{ color: colors.text.secondary }}
                    >
                      {option.value}
                    </Text>
                  </div>
                  {isSelected ? (
                    <IconCheck
                      size={16}
                      color={colors.primary[500]}
                      className="tw:shrink-0 tw:mt-1"
                    />
                  ) : null}
                </button>
              );
            })
          ) : (
            <div className="tw:px-sm tw:py-md">
              <Text className="tw:text-sm" style={{ color: colors.text.secondary }}>
                No matching variables
              </Text>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The amounts that a chart across earnings can be of, sorted by their labels:
 * those that `variation` calculated, or, with `offerUncalculatedVariables`,
 * every amount that the model calculates, which needs no calculation yet.
 */
export function useEarningsVariableOptions({
  variation,
  alsoOfferInputs,
  offerUncalculatedVariables = false,
}: Pick<Props, 'alsoOfferInputs' | 'offerUncalculatedVariables'> & {
  /** The household calculated across earnings, once it is. */
  variation: HouseholdCalculationOutput | null;
}): VariableOption[] {
  const reportYear = useReportYear();
  const metadata = useSelector((state: RootState) => state.metadata);
  return useMemo(() => {
    if (!reportYear || (!offerUncalculatedVariables && !variation?.householdData?.people)) {
      return [];
    }
    const offeredInputs = new Set(alsoOfferInputs ?? []);
    return Object.keys(metadata.variables)
      .filter((varName) => {
        const variable = metadata.variables[varName];
        // Exclude other inputs and marginal_tax_rate (has its own page)
        if (
          !variable ||
          (variable.isInputVariable && !offeredInputs.has(varName)) ||
          varName === 'marginal_tax_rate'
        ) {
          return false;
        }

        // A variable not yet calculated is offered when its owner calculates
        // it on demand, if the chart can show it: yes-or-no, Enum and text
        // values cannot be charted (a type the metadata doesn't give is offered).
        if (offerUncalculatedVariables) {
          const valueType = normalizeVariableValueType(variable.valueType);
          return valueType === 'float' || valueType === 'int' || valueType === '';
        }

        // Check if the variation has array values for this variable
        const value = getValueFromHousehold(varName, reportYear, null, variation!, metadata);
        return Array.isArray(value);
      })
      .map((varName) => ({
        value: varName,
        label: capitalizeFirst(metadata.variables[varName]?.label || varName),
      }))
      .sort(
        (left, right) =>
          left.label.localeCompare(right.label) || left.value.localeCompare(right.value)
      );
  }, [alsoOfferInputs, metadata, offerUncalculatedVariables, reportYear, variation]);
}

/**
 * Earnings Variation page
 * Shows how variables change across different employment income levels
 * Variable selector dropdown + chart with baseline/reform comparison
 */
export default function EarningsVariationSubPage({
  baseline,
  reform,
  simulations,
  policies,
  userPolicies: _userPolicies,
  households: _households,
  baselineVariation: providedBaselineVariation = null,
  reformVariation: providedReformVariation = null,
  renderLoading,
  alsoOfferInputs,
  hideSpmFootnote = false,
  tidyChart = false,
  offerUncalculatedVariables = false,
  selectedVariable: ownerSelectedVariable,
  onSelectedVariableChange,
  inPlaceOfChart,
  earningsAxis,
}: Props) {
  const [ownSelectedVariable, setOwnSelectedVariable] = useState('household_net_income');
  const selectedVariable = ownerSelectedVariable ?? ownSelectedVariable;
  const { look } = useContext(ReportLookContext);
  const countryId = useCurrentCountry();
  const reportYear = useReportYear();
  const normalizedReportYear = reportYear ?? '';
  const metadata = useSelector((state: RootState) => state.metadata);
  const baselineFocusPersonName = useMemo(
    () => getHeadOfHouseholdPersonName(baseline, normalizedReportYear),
    [baseline, normalizedReportYear]
  );
  const reformFocusPersonName = useMemo(
    () => (reform ? getHeadOfHouseholdPersonName(reform, normalizedReportYear) : null),
    [normalizedReportYear, reform]
  );

  // Get policy data for variations
  const baselinePolicy = policies?.find((p) => p.id === simulations[0]?.policyId);
  const reformPolicy = simulations[1] && policies?.find((p) => p.id === simulations[1].policyId);

  // Convert policies to API format
  const baselinePolicyData = useMemo(
    () =>
      baselinePolicy
        ? PolicyAdapter.toCreationPayload(baselinePolicy, metadata.parameters).data
        : {},
    [baselinePolicy, metadata.parameters]
  );
  const reformPolicyData = useMemo(
    () =>
      reformPolicy ? PolicyAdapter.toCreationPayload(reformPolicy, metadata.parameters).data : {},
    [reformPolicy, metadata.parameters]
  );
  const shouldFetchInternally = !providedBaselineVariation;

  // Fetch baseline variation
  const {
    data: baselineVariation,
    isLoading: baselineLoading,
    error: baselineError,
  } = useHouseholdVariation({
    householdId: simulations[0]?.populationId || 'baseline',
    policyId: simulations[0]?.policyId || 'baseline-policy',
    policyData: baselinePolicyData,
    year: normalizedReportYear,
    countryId,
    personName: baselineFocusPersonName,
    enabled:
      shouldFetchInternally && !!reportYear && !!simulations[0]?.populationId && !!baselinePolicy,
  });

  // Fetch reform variation (if reform exists)
  const {
    data: reformVariation,
    isLoading: reformLoading,
    error: reformError,
  } = useHouseholdVariation({
    householdId: simulations[1]?.populationId || 'reform',
    policyId: simulations[1]?.policyId || 'reform-policy',
    policyData: reformPolicyData,
    year: normalizedReportYear,
    countryId,
    personName: reformFocusPersonName ?? baselineFocusPersonName,
    enabled:
      shouldFetchInternally &&
      !!reportYear &&
      !!reform &&
      !!simulations[1]?.populationId &&
      !!reformPolicy,
  });

  const resolvedBaselineVariation = providedBaselineVariation ?? baselineVariation ?? null;
  const resolvedReformVariation = providedReformVariation ?? reformVariation ?? null;

  // Calculated variables with array values, and any of the household's own
  // inputs it was asked to offer.
  const variableOptions = useEarningsVariableOptions({
    variation: resolvedBaselineVariation,
    alsoOfferInputs,
    offerUncalculatedVariables,
  });
  const selectedVariableOption = useMemo(
    () =>
      variableOptions.find((option) => option.value === selectedVariable) ?? {
        value: selectedVariable,
        label: capitalizeFirst(metadata.variables[selectedVariable]?.label || selectedVariable),
      },
    [metadata, selectedVariable, variableOptions]
  );
  // Show loading if either query is still loading
  const isLoading = shouldFetchInternally && (baselineLoading || (reform && reformLoading));

  if (!reportYear) {
    return (
      <Stack gap="md" role="alert">
        <Text c="red">Error: Report year not available</Text>
      </Stack>
    );
  }

  if (baselineError) {
    return <HouseholdVariationError error={baselineError} simulationRole="baseline" />;
  }

  if (reform && reformError) {
    return <HouseholdVariationError error={reformError} simulationRole="reform" />;
  }

  if (isLoading) {
    if (renderLoading) {
      return <>{renderLoading()}</>;
    }
    return (
      <Group className="tw:gap-sm tw:items-center">
        <Spinner size="sm" />
        <Text className="tw:text-sm">Loading earnings variation...</Text>
      </Group>
    );
  }

  // Verify baseline data exists and has required structure
  if (!resolvedBaselineVariation || !resolvedBaselineVariation.householdData?.people) {
    return (
      <Stack gap="md" role="alert">
        <Text c="red">No baseline variation data available</Text>
      </Stack>
    );
  }

  // If reform exists, verify reform data has required structure
  if (reform && resolvedReformVariation && !resolvedReformVariation.householdData?.people) {
    return (
      <Stack gap="md" role="alert">
        <Text c="red">Invalid reform variation data</Text>
      </Stack>
    );
  }

  // On a published page the variable is its author's choice.
  const variablePicker = look !== 'article' && (
    <VariablePicker
      options={variableOptions}
      selected={selectedVariableOption}
      onSelect={(value) => {
        setOwnSelectedVariable(value);
        onSelectedVariableChange?.(value);
      }}
    />
  );

  return (
    <Stack gap="lg">
      {reform && resolvedReformVariation ? (
        <BaselineAndReformChart
          baseline={baseline}
          baselineVariation={resolvedBaselineVariation}
          focusPersonName={baselineFocusPersonName}
          reform={reform}
          reformVariation={resolvedReformVariation!}
          variableName={selectedVariable}
          year={normalizedReportYear}
          tidyChart={tidyChart}
          variablePicker={variablePicker}
          inPlaceOfChart={inPlaceOfChart}
          earningsAxis={earningsAxis}
        />
      ) : (
        <BaselineOnlyChart
          baseline={baseline}
          baselineVariation={resolvedBaselineVariation}
          focusPersonName={baselineFocusPersonName}
          variableName={selectedVariable}
          year={normalizedReportYear}
          tidyChart={tidyChart}
          variablePicker={variablePicker}
          inPlaceOfChart={inPlaceOfChart}
          earningsAxis={earningsAxis}
        />
      )}
      {!hideSpmFootnote && (
        <SPMMethodologyFootnote
          output={[resolvedBaselineVariation, reform ? resolvedReformVariation : null]}
          context="variation"
        />
      )}
    </Stack>
  );
}
