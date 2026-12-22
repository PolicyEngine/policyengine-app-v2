import { useContext, useMemo } from 'react';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import PolicyValuesTable, { reportPolicyColumns } from '@/components/flagship/PolicyValuesTable';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import { ErrorState } from '@/components/flagship/states';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';

/**
 * The policies a household report ran, in its "Policy" section: the
 * baseline unless it is current law, then the reform when the report runs
 * one, read from API v2 with the parameters they set.
 */
export default function HouseholdReportPolicies({
  countryId,
  year,
  baselinePolicyId,
  reformPolicyId,
}: {
  countryId: string;
  /** The report's year: each value is the one in force in it. */
  year: string;
  /** The baseline's policy; null for current law, which has none. */
  baselinePolicyId: string | null;
  /** The reform's policy, null for current law; left out when the report runs no reform. */
  reformPolicyId?: string | null;
}) {
  const { look } = useContext(ReportLookContext);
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
      {/* A published report's figure has the title. */}
      {look === 'app' && <h2 className="tw:text-2xl tw:font-bold tw:text-gray-900">Policy</h2>}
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
          columns={reportPolicyColumns({
            baselinePolicyId: baselinePolicyId ?? V2_CURRENT_LAW_POLICY_ID,
            reformPolicyId:
              reformPolicyId === undefined ? null : (reformPolicyId ?? V2_CURRENT_LAW_POLICY_ID),
            currentLawPolicyId: V2_CURRENT_LAW_POLICY_ID,
            policies: reportPolicies.policies,
          })}
          year={year}
          emptyText="No policy changes for this report"
        />
      )}
    </>
  );
}
