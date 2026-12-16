/** Fixtures for v3's standalone household report page with app v3 on API v2. */
import type { HouseholdCalculationResult } from '@/api/householdCalculation';
import type {
  FlagshipHouseholdRun,
  HouseholdCalculationProvenance,
} from '@/libs/flagship/householdRun';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { BASELINE_RESULT, REFORM_RESULT } from '@/tests/fixtures/libs/flagship/householdRunMocks';
import { STORED_V2_HOUSEHOLD_ID } from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import { REPRODUCTION_SIMULATIONS } from '@/tests/fixtures/pages/report-output/reproduce-in-python/householdSPMReproductionMocks';

/**
 * A side's model version, SPM settings and SPM receipt, as a US
 * household's Python block needs them to reproduce it.
 */
function reproducibleProvenance(sideIndex: number): HouseholdCalculationProvenance {
  const output = REPRODUCTION_SIMULATIONS[sideIndex].output as HouseholdCalculationResult;
  return {
    policyengineBundle: output.policyengine_bundle ?? null,
    spmConfig: output.spm_config,
    spmProvenance: output.spm_provenance,
  };
}

/** The run API v2 answers with: one household report of the stored household under each policy. */
export const V2_RUN: FlagshipHouseholdRun = {
  householdId: STORED_V2_HOUSEHOLD_ID,
  baseline: BASELINE_RESULT,
  reform: REFORM_RESULT,
  netIncome: { baseline: 71000, reform: 72000, change: 1000 },
  components: [],
  programs: [],
  provenance: { baseline: reproducibleProvenance(0), reform: reproducibleProvenance(1) },
  report: { reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT, runId: V2_HOUSEHOLD_REPORT_IDS.RUN },
};

/** The standard deduction the reform (HOUSEHOLD_REFORM_POLICY_ITEM) sets, as the Policy section shows it. */
export const HOUSEHOLD_REFORM_POLICY_VALUE = '$20,000';
