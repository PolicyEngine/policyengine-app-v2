import { useSelector } from 'react-redux';
import ParameterTable from '@/components/report/ParameterTable';
import { getParamDefinitionDate } from '@/constants';
import { colors } from '@/designTokens';
import { useNameLabels } from '@/hooks/useNameLabels';
import { useReportYear } from '@/hooks/useReportYear';
import { RootState } from '@/store';
import { Policy } from '@/types/ingredients/Policy';
import { UserPolicy } from '@/types/ingredients/UserPolicy';
import { buildColumnHeaderText } from '@/utils/policyColumnHeaders';
import {
  calculateColumnWidths,
  collectUniqueParameterNames,
  determinePolicyColumns,
  extractPoliciesFromArray,
  getCurrentLawParameterValue,
  getParameterValueFromPolicy,
  hasCurrentLawPolicy,
  type ListFormatter,
} from '@/utils/policyTableHelpers';

interface PolicySubPageProps {
  policies?: Policy[];
  userPolicies?: UserPolicy[];
  reportType: 'economy' | 'household';
}

/**
 * PolicySubPage - Displays policy information in Design 4 table format
 *
 * Shows all policies side-by-side in a comparison table with smart column
 * collapsing when policies are identical. Displays all parameters across
 * all policies in a unified view.
 */
export default function PolicySubPage({ policies, userPolicies }: PolicySubPageProps) {
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const currentLawId = useSelector((state: RootState) => state.metadata.currentLawId);
  const reportYear = useReportYear();
  const reportDate = getParamDefinitionDate(reportYear ?? undefined);
  const nameLabels = useNameLabels();

  if (!policies || policies.length === 0) {
    return <div>No policy data available</div>;
  }

  // Extract baseline and reform from policies array
  const { baseline, reform } = extractPoliciesFromArray(policies);

  // Determine if current law column is needed (none of the policies is current law)
  const needsCurrentLawColumn = !hasCurrentLawPolicy(policies, currentLawId);

  // Determine column structure with smart collapsing
  const columns = determinePolicyColumns(undefined, baseline, reform);

  // Collect all unique parameter names across all policies
  const paramList = collectUniqueParameterNames(policies);

  // Check if there are no policy changes (all policies are current law or have no parameters)
  const hasNoPolicyChanges =
    paramList.length === 0 || (policies.length === 1 && policies[0].id === String(currentLawId));

  // A list of names reads by its labels (see useNameLabels), which the rule
  // picks from every list the report's policies give it.
  // While the labels load, a list shows "…", not its codes; if they fail, its codes.
  const formatList: ListFormatter = (paramName, list) =>
    nameLabels.status === 'loading'
      ? '…'
      : nameLabels
          .forList(
            paramName,
            ...policies.flatMap(
              (policy) =>
                policy.parameters
                  ?.filter((param) => param.name === paramName)
                  .flatMap((param) => param.values.map((interval) => interval.value)) ?? []
            )
          )
          .listText(list);

  // Calculate column width percentages (including current law column if needed)
  const totalValueColumns = columns.length + (needsCurrentLawColumn ? 1 : 0);
  const { labelColumnWidth, valueColumnWidth } = calculateColumnWidths(totalValueColumns);

  return (
    <div>
      <h2 className="tw:text-2xl tw:font-bold tw:text-gray-900 tw:mb-md">Policy information</h2>

      {hasNoPolicyChanges && (
        <p style={{ fontStyle: 'italic', color: colors.text.tertiary }}>
          No policy changes for this report
        </p>
      )}

      <ParameterTable
        parameterNames={paramList}
        parameters={parameters}
        columns={columns}
        needsCurrentLawColumn={needsCurrentLawColumn}
        labelColumnWidth={labelColumnWidth}
        valueColumnWidth={valueColumnWidth}
        renderColumnHeader={(column) => buildColumnHeaderText(column, userPolicies, currentLawId)}
        renderCurrentLawValue={(paramName) =>
          getCurrentLawParameterValue(paramName, parameters, reportDate, formatList)
        }
        renderColumnValue={(column, paramName) => {
          // For merged columns, just use the first policy since they're equal
          const policy = column.policies[0];
          // If policy is current law, get value from metadata (policy.parameters will be empty)
          if (policy && policy.id === String(currentLawId)) {
            return getCurrentLawParameterValue(paramName, parameters, reportDate, formatList);
          }
          return getParameterValueFromPolicy(policy, paramName, parameters, reportDate, formatList);
        }}
      />
    </div>
  );
}
