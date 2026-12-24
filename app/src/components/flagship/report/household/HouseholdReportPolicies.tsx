import { useMemo } from 'react';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import PolicyValuesTable, {
  reportPolicyColumns,
  type PolicyValuesColumn,
} from '@/components/flagship/PolicyValuesTable';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import { ErrorState } from '@/components/flagship/states';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';

/**
 * The columns, with a "Baseline" column first when the report's baseline is
 * custom and its policy, current law, has none: it sets no values, so it
 * shows current law's.
 */
function withBaselineColumn(
  columns: PolicyValuesColumn[],
  customBaseline: boolean
): PolicyValuesColumn[] {
  return customBaseline && !columns.some((column) => column.heading === 'Baseline')
    ? [{ heading: 'Baseline', parameters: [], comparedWith: true }, ...columns]
    : columns;
}

/**
 * The policies a household report ran, in its "Policy" section: the
 * baseline unless it is current law, then the reform when the report runs
 * one, read from API v2 with the parameters they set. The section's card
 * (`HouseholdReportSection`, or a published report's figure) holds its title.
 */
export default function HouseholdReportPolicies({
  countryId,
  year,
  baselinePolicyId,
  reformPolicyId,
  customBaseline = false,
}: {
  countryId: string;
  /** The report's year: each value is the one in force in it. */
  year: string;
  /** The baseline's policy; null for current law, which has none. */
  baselinePolicyId: string | null;
  /** The reform's policy, null for current law; left out when the report runs no reform. */
  reformPolicyId?: string | null;
  /**
   * Whether the report's baseline has a policy or a dynamic of its own. A
   * baseline with only a dynamic still gets a "Baseline" column, holding
   * current law's values, as the report's "Model assumptions" table has one.
   */
  customBaseline?: boolean;
}) {
  const reportPolicies = useV2ReportPolicies(
    countryId,
    [baselinePolicyId ?? undefined, reformPolicyId ?? undefined],
    { retryOnMount: false }
  );
  const parameterNames = useMemo(
    () => [
      ...new Set(
        reportPolicies.policies.flatMap(
          (policy) => policy.parameters?.map((parameter) => parameter.name) ?? []
        )
      ),
    ],
    [reportPolicies.policies]
  );
  const parameters = useEnsureV3Parameters(parameterNames);
  return (
    <>
      {reportPolicies.failedPolicyIds.length > 0 || parameters.status === 'error' ? (
        <ErrorState
          compact
          title="The report's policies could not be loaded"
          description={
            parameters.status === 'error' ? (parameters.message ?? undefined) : undefined
          }
          onRetry={() => {
            void reportPolicies.retry();
            if (parameters.status === 'error') {
              void parameters.retry();
            }
          }}
        />
      ) : reportPolicies.isLoading || parameters.waiting ? (
        <LoadingStatus>Loading the report&apos;s policies</LoadingStatus>
      ) : (
        <PolicyValuesTable
          columns={withBaselineColumn(
            reportPolicyColumns({
              baselinePolicyId: baselinePolicyId ?? V2_CURRENT_LAW_POLICY_ID,
              reformPolicyId:
                reformPolicyId === undefined ? null : (reformPolicyId ?? V2_CURRENT_LAW_POLICY_ID),
              currentLawPolicyId: V2_CURRENT_LAW_POLICY_ID,
              policies: reportPolicies.policies,
            }),
            customBaseline
          )}
          year={year}
          emptyText="No policy changes for this report"
        />
      )}
    </>
  );
}
