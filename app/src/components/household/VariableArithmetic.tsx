import { useContext, useMemo, useState } from 'react';
import { IconCircleMinus, IconCirclePlus, IconTriangleFilled } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import { Button, Text } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';
import { useReportYear } from '@/hooks/useReportYear';
import { RootState } from '@/store';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';
import { MetadataState } from '@/types/metadata';
import { calculateVariableComparison } from '@/utils/householdComparison';
import { getDisplayStyleConfig } from '@/utils/householdDisplayStyles';
import { getVariableDisplayText } from '@/utils/householdDisplayText';
import {
  compareParts,
  formatVariableValue,
  shouldShowVariable,
  type Membership,
  type PartPolicies,
} from '@/utils/householdValues';

interface VariableArithmeticProps {
  partPolicies?: PartPolicies;
  membership?: Membership;
  variableName: string;
  baseline: HouseholdCalculationOutput;
  reform: HouseholdCalculationOutput | null;
  isAdd: boolean;
  defaultExpanded?: boolean;
  childrenOnly?: boolean;
  childVisibility?: 'nonzero' | 'all';
  /** An unchanged line shows its value ("stayed the same at $30,000"), not its change of 0. */
  unchangedShowsValue?: boolean;
}

/**
 * Recursive component that renders a variable and its children
 * Supports both single mode (baseline only) and comparison mode (baseline vs reform)
 *
 * Based on the v1 app's VariableArithmetic component
 */
export default function VariableArithmetic({
  partPolicies,
  membership,
  variableName,
  baseline,
  reform,
  isAdd,
  defaultExpanded = false,
  childrenOnly = false,
  childVisibility = 'nonzero',
  unchangedShowsValue = false,
}: VariableArithmeticProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { look } = useContext(ReportLookContext);
  const reportYear = useReportYear();
  const variables = useSelector((state: RootState) => state.metadata.variables);
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const partParameterValues = useSelector(
    (state: RootState) => state.metadata.v2PartParameterValues
  );
  const entities = useSelector((state: RootState) => state.metadata.entities);
  const metadata = useMemo(
    () => ({ variables, parameters, entities }) as MetadataState,
    [variables, parameters, entities]
  );

  const variable = variables[variableName];
  if (!variable) {
    return null;
  }

  // Calculate comparison (handles both single and comparison modes)
  const isComparisonMode = reform !== null;
  const comparison = calculateVariableComparison(variableName, baseline, reform, metadata);

  // Only the side counting this component contributes to the change.
  if (membership) {
    const amount =
      membership === 'includes' ? (comparison.reformValue ?? 0) : comparison.baselineValue;
    const effect = (membership === 'includes' ? amount : -amount) * (isAdd ? 1 : -1);
    comparison.displayValue = Math.abs(effect);
    comparison.direction = effect > 0 ? 'increase' : effect < 0 ? 'decrease' : 'no-change';
  }

  const policies = reform ? partPolicies : { ...partPolicies, reform: partPolicies?.baseline };
  const children = (list: unknown, added: boolean) =>
    compareParts(
      list,
      String(reportYear),
      { parameters, v2PartParameterValues: partParameterValues },
      policies
    )
      .filter(
        ({ part, membership: change }) =>
          childVisibility === 'all' ||
          change ||
          shouldShowVariable(part, baseline, reform, metadata, false)
      )
      .map(({ part, membership: change }) => (
        <VariableArithmetic
          key={`${added}-${part}`}
          variableName={part}
          baseline={baseline}
          reform={reform}
          partPolicies={policies}
          membership={change}
          isAdd={added}
          unchangedShowsValue={unchangedShowsValue}
        />
      ));
  const childNodes = membership
    ? []
    : [...children(variable.adds, isAdd), ...children(variable.subtracts, !isAdd)];
  // Nobody can open a line of a link's picture.
  const expandable = childNodes.length > 0 && look !== 'picture';

  // If childrenOnly, just render the children without the parent node
  if (childrenOnly) {
    return <>{childNodes}</>;
  }

  // Get display text and style configuration
  const displayText = membership
    ? `The reform ${membership} ${variable.label}`
    : getVariableDisplayText(variable.label, comparison, isComparisonMode);
  const styleConfig = getDisplayStyleConfig(isComparisonMode, comparison.direction, isAdd);

  // Create arrow element based on configuration (hide if no change)
  const showArrow = comparison.direction !== 'no-change';
  const Arrow = showArrow ? (
    <IconTriangleFilled
      size={14}
      style={{
        color: styleConfig.arrowColor,
        transform: styleConfig.arrowDirection === 'down' ? 'rotate(180deg)' : undefined,
      }}
    />
  ) : null;

  return (
    <div>
      <div
        role={expandable ? 'button' : undefined}
        tabIndex={expandable ? 0 : undefined}
        style={{
          padding: spacing.md,
          borderLeft: `3px solid ${styleConfig.borderColor}`,
          paddingLeft: spacing.lg,
          cursor: expandable ? 'pointer' : 'default',
          transition: 'background-color 0.2s ease',
        }}
        onClick={() => expandable && setExpanded(!expanded)}
        onKeyDown={(e) => {
          if (expandable && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setExpanded(!expanded);
          }
        }}
        onMouseEnter={(e) => {
          if (expandable) {
            e.currentTarget.style.backgroundColor = colors.gray[50];
          }
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        <div className="tw:flex tw:justify-between tw:items-center">
          <div className="tw:flex tw:items-center" style={{ gap: spacing.sm }}>
            <Text size="md" fw={typography.fontWeight.normal} style={{ color: colors.gray[600] }}>
              {displayText}
            </Text>
            {Arrow}
            <Text
              size="md"
              fw={typography.fontWeight.semibold}
              style={{ color: styleConfig.valueColor }}
            >
              {formatVariableValue(
                variable,
                !membership && unchangedShowsValue && comparison.direction === 'no-change'
                  ? comparison.baselineValue
                  : comparison.displayValue,
                0
              )}
            </Text>
          </div>
          {expandable && (
            <Button variant="ghost" size="icon" className="tw:h-6 tw:w-6">
              {expanded ? <IconCircleMinus size={20} /> : <IconCirclePlus size={20} />}
            </Button>
          )}
        </div>
      </div>

      {/* Render children when expanded */}
      {expanded && expandable && (
        <div
          style={{
            marginLeft: spacing.md,
            borderLeft: `2px solid ${styleConfig.borderColor}`,
          }}
        >
          {childNodes}
        </div>
      )}
    </div>
  );
}
