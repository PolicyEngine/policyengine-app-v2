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
 * they set. A report on current law alone has no such card.
 */
export default function HouseholdReportPolicies({
  countryId,
  baselinePolicyId,
  reformPolicyId,
  baselineName,
}: {
  countryId: string;
  /** The baseline's policy; null for current law, which has none. */
  baselinePolicyId: string | null;
  /** The reform's policy, null for current law; left out when the report runs no reform. */
  reformPolicyId?: string | null;
  /** The baseline's name, when the saved or published report has one. */
  baselineName?: string | null;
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
  const failed = reportPolicies.failedPolicyIds.length > 0 || parameters.status === 'error';
  return (
    <PolicyValuesTable
      // A published report's figure has the title.
      title={look === 'app' ? 'Policy changes' : undefined}
      columns={reportPolicyColumns({
        baselinePolicyId: baselinePolicyId ?? V2_CURRENT_LAW_POLICY_ID,
        reformPolicyId:
          reformPolicyId === undefined ? null : (reformPolicyId ?? V2_CURRENT_LAW_POLICY_ID),
        currentLawPolicyId: V2_CURRENT_LAW_POLICY_ID,
        policies: reportPolicies.policies,
        baselineName: baselineName ?? reportBaselineLabel(null, baselinePolicy),
      })}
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
