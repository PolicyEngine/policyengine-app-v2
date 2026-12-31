import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { simulationPolicyId, V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { useV2ReportPolicies, type V2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import type { V2PageReport } from '@/hooks/useV2Reports';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { withReportGrowthSettings } from '@/libs/flagship/reportGrowthSettings';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { policyParameterNames } from '@/libs/flagship/v3ParameterNames';
import type { RootState } from '@/store';
import type { Policy } from '@/types/ingredients/Policy';

export interface V2ReportProvisions {
  reformPolicyId: string | undefined;
  baselinePolicyId: string | undefined;
  /** The read of the report's two policies. */
  reportPolicies: V2ReportPolicies;
  /** Whether the parameters the policies set are in the metadata store. */
  reportParameters: ReturnType<typeof useEnsureV3Parameters>;
  /** The reform's policy, once read; none for current law. */
  reformPolicy: Policy | undefined;
  baselinePolicy: Policy | undefined;
  /** What the reform changes, with every dated value the run had; none until both reads are in. */
  provisions: RunReportProvision[];
  /** What the baseline policy changes from current law. */
  baselineProvisions: RunReportProvision[];
  /**
   * The changes are on their way until the reform policy and its parameters
   * load. A reform simulation that runs current law changes nothing.
   */
  provisionsLoading: boolean;
  reformPolicyFailed: boolean;
}

/**
 * What an API v2 economy report's reform and baseline change, read from
 * their policies, in the report's year: the report stores neither.
 */
export function useV2ReportProvisions(
  countryId: string,
  report: Pick<V2PageReport, 'baseline_simulation' | 'reform_simulation' | 'year'> | undefined,
  /** The growth settings the reader's saved report keeps: an indexed change gets its own back. */
  growthSettings?: Parameters<typeof withReportGrowthSettings>[1]
): V2ReportProvisions {
  const parameters = useSelector((root: RootState) => root.metadata.parameters);
  const year = report?.year ? String(report.year) : undefined;
  const reformPolicyId = report ? simulationPolicyId(report.reform_simulation) : undefined;
  const baselinePolicyId = report ? simulationPolicyId(report.baseline_simulation) : undefined;
  const reportPolicies = useV2ReportPolicies(countryId, [reformPolicyId, baselinePolicyId]);
  const reformPolicy = reportPolicies.policies.find((policy) => policy.id === reformPolicyId);
  const baselinePolicy = reportPolicies.policies.find((policy) => policy.id === baselinePolicyId);
  const parameterNames = useMemo(
    () =>
      policyParameterNames([
        ...(reformPolicy?.parameters ?? []),
        ...(baselinePolicy?.parameters ?? []),
      ]),
    [reformPolicy, baselinePolicy]
  );
  const reportParameters = useEnsureV3Parameters(parameterNames);
  const parametersReady = reportParameters.status === 'ready';
  const provisions = useMemo(
    () =>
      reformPolicy && parametersReady
        ? withReportGrowthSettings(
            provisionsFromPolicy(reformPolicy, parameters, year, countryId),
            growthSettings
          )
        : [],
    [reformPolicy, parametersReady, parameters, year, countryId, growthSettings]
  );
  const baselineProvisions = useMemo(
    () =>
      baselinePolicy && parametersReady
        ? provisionsFromPolicy(baselinePolicy, parameters, year, countryId)
        : [],
    [baselinePolicy, parametersReady, parameters, year, countryId]
  );
  const reformPolicyFailed =
    !!reformPolicyId && reportPolicies.failedPolicyIds.includes(reformPolicyId);
  const provisionsLoading =
    !!reformPolicyId &&
    reformPolicyId !== V2_CURRENT_LAW_POLICY_ID &&
    !reformPolicyFailed &&
    reportParameters.status !== 'error' &&
    !(reformPolicy && parametersReady);
  return {
    reformPolicyId,
    baselinePolicyId,
    reportPolicies,
    reportParameters,
    reformPolicy,
    baselinePolicy,
    provisions,
    baselineProvisions,
    provisionsLoading,
    reformPolicyFailed,
  };
}
