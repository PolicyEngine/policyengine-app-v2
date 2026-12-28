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
  formatVariableValue,
  getParameterNamedParts,
  shouldShowVariable,
} from '@/utils/householdValues';

interface VariableArithmeticProps {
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

  // Get child variables (adds and subtracts)
  let addsArray: string[] = [];
  let subtractsArray: string[] = [];

  // A parameter name stands for the list it holds in the report's year: from
  // the whole parameter list on v1, from the variables' part values on v2.
  const instant = `${reportYear}-01-01`;
  if (variable.adds) {
    if (typeof variable.adds === 'string') {
      addsArray = getParameterNamedParts(variable.adds, instant, parameters, partParameterValues);
    } else if (Array.isArray(variable.adds)) {
      addsArray = variable.adds;
    }
  }

  if (variable.subtracts) {
    if (typeof variable.subtracts === 'string') {
      subtractsArray = getParameterNamedParts(
        variable.subtracts,
        instant,
        parameters,
        partParameterValues
      );
    } else if (Array.isArray(variable.subtracts)) {
      subtractsArray = variable.subtracts;
    }
  }

  // Allow the root level to force-show direct children while deeper levels
  // continue hiding zero-value branches.
  const visibleAdds =
    childVisibility === 'all'
      ? addsArray
      : addsArray.filter((v) => shouldShowVariable(v, baseline, reform, metadata, false));
  const visibleSubtracts =
    childVisibility === 'all'
      ? subtractsArray
      : subtractsArray.filter((v) => shouldShowVariable(v, baseline, reform, metadata, false));

  // Recursively render children
  const childAddNodes = visibleAdds.map((childVar) => (
    <VariableArithmetic
      key={childVar}
      variableName={childVar}
      baseline={baseline}
      reform={reform}
      isAdd={isAdd} // Children of additions keep the same sign
      defaultExpanded={false}
      childVisibility="nonzero"
      unchangedShowsValue={unchangedShowsValue}
    />
  ));

  const childSubtractNodes = visibleSubtracts.map((childVar) => (
    <VariableArithmetic
      key={childVar}
      variableName={childVar}
      baseline={baseline}
      reform={reform}
      isAdd={!isAdd} // Children of subtractions flip the sign
      defaultExpanded={false}
      childVisibility="nonzero"
      unchangedShowsValue={unchangedShowsValue}
    />
  ));

  const childNodes = [...childAddNodes, ...childSubtractNodes];
  // Nobody can open a line of a link's picture.
  const expandable = childNodes.length > 0 && look !== 'picture';

  // If childrenOnly, just render the children without the parent node
  if (childrenOnly) {
    return <>{childNodes}</>;
  }

  // Get display text and style configuration
  const displayText = getVariableDisplayText(variable.label, comparison, isComparisonMode);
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
                unchangedShowsValue && comparison.direction === 'no-change'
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
