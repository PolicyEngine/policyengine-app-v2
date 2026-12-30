import type { QueryClient } from '@tanstack/react-query';
import { readsV2Report, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import {
  fetchV2PolicyItem,
  parametersFromPolicyJson,
  parametersFromV2Policy,
} from '@/api/reformStore';
import { fetchReportById } from '@/api/report';
import { fetchSimulationById } from '@/api/simulation';
import {
  fetchV2ReportSummary,
  simulationPolicyId,
  V2_CURRENT_LAW_POLICY_ID,
} from '@/api/v2Reports';
import { v2ReportQueryKeys } from '@/hooks/useV2Reports';
import type { CountryId } from '@/libs/countries';
import { readV1Policy } from '@/libs/flagship/policyChecks';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import { V2_POLICY_GC_TIME, v2PolicyKey } from '@/libs/queryKeys';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';

/**
 * A saved report's changes: the parameters its reform simulation's policy
 * sets, each with its dated values, read from the API. No saved report
 * keeps a copy of them, so a re-run, a transfer and the match of a reform
 * with its newest report all read them here. A report on the API v2
 * routes reads its reform simulation's v2 policy; any other reads its
 * API v1 report's reform simulation and that simulation's policy. A
 * reform that runs current law sets none. Every read goes through the
 * query cache under the keys the report page and the reform stores use,
 * so a policy is requested once per session.
 *
 * Rejects when the report, its reform simulation or its policy cannot be
 * read, or when the record names no report.
 */
export async function savedReportReformParameters(
  queryClient: QueryClient,
  countryId: CountryId,
  report: Pick<FlagshipReportRecord, 'reportId' | 'apiReportId'>,
  parameterMetadata?: ParameterMetadataCollection | null
): Promise<Parameter[]> {
  if (readsV2Report(report)) {
    const reportId = report.reportId;
    const summary = await queryClient.fetchQuery({
      queryKey: v2ReportQueryKeys.summary(countryId, reportId),
      queryFn: () => fetchV2ReportSummary(countryId, reportId),
      staleTime: 60_000,
    });
    if (!summary) {
      throw new Error(`API v2 has no report ${reportId}`);
    }
    const policyId = simulationPolicyId(summary.reform_simulation);
    if (policyId === V2_CURRENT_LAW_POLICY_ID) {
      return [];
    }
    const policy = await queryClient.fetchQuery({
      queryKey: v2PolicyKey(countryId, policyId),
      queryFn: () => fetchV2PolicyItem(countryId, policyId),
      staleTime: Infinity,
      gcTime: V2_POLICY_GC_TIME,
    });
    return parametersFromV2Policy(policy);
  }

  const apiReportId = report.apiReportId;
  if (!apiReportId) {
    throw new Error('The saved report names no report to read its policy from');
  }
  const apiReport = await queryClient.fetchQuery({
    queryKey: flagshipReportQueryKeys.status(countryId, apiReportId),
    queryFn: () => fetchReportById(countryId, apiReportId),
    staleTime: 60_000,
  });
  const reformSimulationId = apiReport.simulation_2_id;
  if (reformSimulationId === null || reformSimulationId === undefined) {
    throw new Error(`API v1 report ${apiReportId} names no reform simulation`);
  }
  const simulation = await queryClient.fetchQuery({
    queryKey: flagshipReportQueryKeys.simulation(countryId, String(reformSimulationId)),
    queryFn: () => fetchSimulationById(countryId, String(reformSimulationId)),
    staleTime: Infinity,
  });
  if (simulation.policy_id === null || simulation.policy_id === undefined) {
    throw new Error(`API v1 simulation ${reformSimulationId} names no policy`);
  }
  const policy = await readV1Policy(queryClient, countryId, String(simulation.policy_id));
  return parametersFromPolicyJson(policy.policy_json, parameterMetadata);
}
