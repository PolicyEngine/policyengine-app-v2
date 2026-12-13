import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  CURRENT_LAW_POLICY_METADATA,
  REFORM_POLICY_METADATA,
} from '@/tests/fixtures/api/publicApi/v2ReportPolicyMocks';
import {
  BASELINE_SIMULATION_ID,
  EXISTING_REPORT_ID,
  EXISTING_REPORT_METADATA,
  nationwideSimulationMetadata,
  REFORM_SIMULATION_ID,
} from '@/tests/fixtures/hooks/useFlagshipReportMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** A v1 report that changes the standard deduction and a removed bracket threshold. */
export function reportWithRemovedParameterRoutes(
  status: 'complete' | 'pending',
  missingParameters: string[] | null
) {
  const ok = (result: unknown) => jsonResponse({ status: 'ok', result });
  return {
    [`/us/report/${EXISTING_REPORT_ID}`]: () =>
      ok({
        ...EXISTING_REPORT_METADATA,
        status,
        output: status === 'complete' ? JSON.stringify(createMockSocietyWideOutput()) : null,
      }),
    [`/us/simulation/${BASELINE_SIMULATION_ID}`]: () =>
      ok(nationwideSimulationMetadata(BASELINE_SIMULATION_ID, CURRENT_LAW_POLICY_METADATA.id)),
    [`/us/simulation/${REFORM_SIMULATION_ID}`]: () =>
      ok(nationwideSimulationMetadata(REFORM_SIMULATION_ID, REFORM_POLICY_METADATA.id)),
    [`/us/policy/${CURRENT_LAW_POLICY_METADATA.id}`]: () => ok(CURRENT_LAW_POLICY_METADATA),
    [`/us/policy/${REFORM_POLICY_METADATA.id}`]: () =>
      ok({
        ...REFORM_POLICY_METADATA,
        missing_parameters: missingParameters,
        policy_json: {
          ...REFORM_POLICY_METADATA.policy_json,
          [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 },
        },
      }),
  };
}
