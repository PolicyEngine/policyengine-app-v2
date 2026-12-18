import { congressionalDistrictScope } from '@/contexts/congressional-district/utils';

export function canShowCongressionalDistrictImpactCard({
  countryId,
  reformPolicyId,
  baselinePolicyId,
  year,
  region,
}: {
  countryId: string;
  reformPolicyId?: string | null;
  baselinePolicyId?: string | null;
  year?: string | null;
  region?: string | null;
}): boolean {
  if (countryId !== 'us' || !reformPolicyId || !baselinePolicyId || !year) {
    return false;
  }
  return congressionalDistrictScope(region) !== null;
}
