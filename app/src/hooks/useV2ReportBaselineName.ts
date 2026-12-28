import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { reportBaselineLabel } from '@/libs/flagship/reportBaseline';

/**
 * The name a report's cards head its baseline's column with, as its
 * "Policy changes" names it: the saved report's name for its baseline, else
 * the baseline policy's, read from API v2 (`/v2/policies`). Null for a
 * baseline policy that sets nothing, that could not be read or that is
 * still being read, whose column is "Baseline".
 */
export function useV2ReportBaselineName(
  countryId: string,
  baselinePolicyId: string | null | undefined,
  baselineName: string | null | undefined
): string | null {
  // The policy is read only when the saved report doesn't name the baseline.
  // A name it stores empty is still its name, as "Policy changes" takes it
  // (`??`): the column then reads "Baseline".
  const reportPolicies = useV2ReportPolicies(
    countryId,
    [baselineName != null ? undefined : (baselinePolicyId ?? undefined)],
    { retryOnMount: false }
  );
  return (
    baselineName ??
    reportBaselineLabel(
      null,
      reportPolicies.policies.find((policy) => policy.id === baselinePolicyId)
    )
  );
}
