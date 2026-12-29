import { useContext, useMemo } from 'react';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import PolicyValuesTable, { reportPolicyColumns } from '@/components/flagship/PolicyValuesTable';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { reportBaselineLabel } from '@/libs/flagship/reportBaseline';
import { policyParameterNames } from '@/libs/flagship/v3ParameterNames';

/**
 * The policies a household report ran, in the card a society-wide report
 * lists its own in ("Policy changes"), with every period they set and its
 * dates: the baseline, under its name, unless it is current law, then the
 * reform when the report runs one, read from API v2 with the parameters
 * they set. A report on current law alone has no such card. With
 * `customBaseline`, a baseline that has a dynamic and no policy gets a
 * "Baseline" column too, as the report's "Model assumptions" has one.
 */
export default function HouseholdReportPolicies({
  countryId,
  baselinePolicyId,
  reformPolicyId,
  baselineName,
  customBaseline = false,
}: {
  countryId: string;
  /** The baseline's policy; null for current law, which has none. */
  baselinePolicyId: string | null;
  /** The reform's policy, null for current law; left out when the report runs no reform. */
  reformPolicyId?: string | null;
  /** The baseline's name, when the saved or published report has one. */
  baselineName?: string | null;
  /**
   * Whether the report's baseline has a policy or a dynamic of its own. A
   * baseline with only a dynamic still gets a "Baseline" column, holding
   * current law's values, as the report's "Model assumptions" table has one.
   */
  customBaseline?: boolean;
}) {
  const { look } = useContext(ReportLookContext);
  const reportPolicies = useV2ReportPolicies(
    countryId,
    [baselinePolicyId ?? undefined, reformPolicyId ?? undefined],
    { retryOnMount: false }
  );
  const parameterNames = useMemo(
    () =>
      policyParameterNames(reportPolicies.policies.flatMap((policy) => policy.parameters ?? [])),
    [reportPolicies.policies]
  );
  const parameters = useEnsureV3Parameters(parameterNames);
  const baselinePolicy = reportPolicies.policies.find((policy) => policy.id === baselinePolicyId);
  const policyColumns = reportPolicyColumns({
    baselinePolicyId: baselinePolicyId ?? V2_CURRENT_LAW_POLICY_ID,
    reformPolicyId:
      reformPolicyId === undefined ? null : (reformPolicyId ?? V2_CURRENT_LAW_POLICY_ID),
    currentLawPolicyId: V2_CURRENT_LAW_POLICY_ID,
    policies: reportPolicies.policies,
    baselineName: baselineName ?? reportBaselineLabel(null, baselinePolicy),
  });
  // A custom baseline whose policy is current law (it has only a dynamic) still gets a
  // Baseline column: it sets no values, so it shows current law's, plain.
  const columns =
    customBaseline && (baselinePolicyId ?? V2_CURRENT_LAW_POLICY_ID) === V2_CURRENT_LAW_POLICY_ID
      ? [{ heading: 'Baseline', parameters: [], comparedWith: true }, ...policyColumns]
      : policyColumns;
  const failed = reportPolicies.failedPolicyIds.length > 0 || parameters.status === 'error';
  return (
    <PolicyValuesTable
      // A published report's figure has the title.
      title={look === 'app' ? 'Policy changes' : undefined}
      columns={columns}
      status={
        failed ? 'error' : reportPolicies.isLoading || parameters.waiting ? 'loading' : 'ready'
      }
      onRetry={() => {
        void reportPolicies.retry();
        if (parameters.status === 'error') {
          void parameters.retry();
        }
      }}
      emptyText={look === 'article' ? 'No policy changes for this report' : undefined}
    />
  );
}
