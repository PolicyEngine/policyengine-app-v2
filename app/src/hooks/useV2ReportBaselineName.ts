import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { reportBaselineLabel } from '@/libs/flagship/reportBaseline';

/**
 * The name a report's cards head its baseline's column with, as its
 * "Policy changes" names it: for a baseline with a policy of its own, the
 * saved report's name for it, else the policy's, read from API v2
 * (`/v2/policies`). Null for a baseline whose policy is current law (one
 * with only a dynamic), sets nothing, could not be read or is still being
 * read: its column is "Baseline".
 */
export function useV2ReportBaselineName(
  countryId: string,
  baselinePolicyId: string | null | undefined,
  baselineName: string | null | undefined
): string | null {
  const ownPolicy = Boolean(baselinePolicyId) && baselinePolicyId !== V2_CURRENT_LAW_POLICY_ID;
  // The policy is read only when the saved report doesn't name the baseline.
  // A name it stores empty is still its name, as "Policy changes" takes it
  // (`??`): the column then reads "Baseline".
  const reportPolicies = useV2ReportPolicies(
    countryId,
    [ownPolicy && baselineName == null ? baselinePolicyId! : undefined],
    { retryOnMount: false }
  );
  if (!ownPolicy) {
    return null;
  }
  return (
    baselineName ??
    reportBaselineLabel(
      null,
      reportPolicies.policies.find((policy) => policy.id === baselinePolicyId)
    )
  );
}
