import type { HouseholdBreakdownSource } from '@/components/flagship/report/household/HouseholdBreakdowns';
import {
  BASELINE_POLICY_ID,
  CREATED_HOUSEHOLD_ID,
  REFORM_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import { SPM_TEST_YEAR } from '@/tests/fixtures/spm/spmMocks';
import { reviewOutput } from '@/tests/fixtures/spm/spmReviewMocks';

/** A US household's run, in the review fixtures' shape: one adult, the SPM test year. */
export const SPM_REVIEW_BREAKDOWN_SOURCE: HouseholdBreakdownSource = {
  countryId: 'us',
  year: SPM_TEST_YEAR,
  householdId: String(CREATED_HOUSEHOLD_ID),
  baselinePolicyId: BASELINE_POLICY_ID,
  reformPolicyId: REFORM_POLICY_ID,
  baseline: reviewOutput('baseline').householdData,
  reform: reviewOutput('reform').householdData,
  gains: true,
};

/** A v1 policy record as the policy route returns it, with no parameters set. */
export function policyRecordWithoutParameters(policyId: string) {
  return { id: policyId, country_id: 'us', api_version: '1', policy_json: {}, label: null };
}

/** Each policy's variation, calculated with its SPM settings and receipt. */
export function variationWithSPMReceipt({ policyId }: { policyId: string }) {
  return {
    data: reviewOutput(policyId === BASELINE_POLICY_ID ? 'baseline' : 'reform', true),
    isLoading: false,
    error: null,
  };
}
