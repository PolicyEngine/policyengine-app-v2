import { normalizeDistrictId } from '@/adapters/congressional-district/congressionalDistrictDataAdapter';
import { congressionalDistrictScope } from '@/contexts/congressional-district/utils';

type OutcomeMapPoint = { geoId: string; label: string; value: number };
export type DistrictOutcomePayload = {
  district: string;
  winner_percentage?: number;
  loser_percentage?: number;
};
type DistrictPayloadAvailability = {
  expectedDistrictIds: string[];
  hasCompleteCoverage: boolean;
  hasCompleteWinnerData: boolean;
  hasCompleteLoserData: boolean;
};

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

export function buildOutcomeMapData(
  districts: DistrictOutcomePayload[],
  metric: 'winner' | 'loser',
  labelLookup: Map<string, string>
): { points: OutcomeMapPoint[]; missingCount: number } {
  const points: OutcomeMapPoint[] = [];
  let missingCount = 0;

  districts.forEach((district) => {
    const districtId = normalizeDistrictId(district.district);
    const value = metric === 'winner' ? district.winner_percentage : district.loser_percentage;

    if (typeof value !== 'number') {
      missingCount += 1;
      return;
    }

    points.push({
      geoId: districtId,
      label: labelLookup.get(districtId) ?? `District ${districtId}`,
      value,
    });
  });

  return { points, missingCount };
}

export function getExpectedDistrictIds(
  labelLookup: Map<string, string>,
  stateCode: string | null
): string[] {
  const districtIds = Array.from(labelLookup.keys());
  if (!stateCode) {
    return districtIds;
  }

  const statePrefix = `${stateCode.toUpperCase()}-`;
  return districtIds.filter((districtId) => districtId.startsWith(statePrefix));
}

export function getDistrictPayloadAvailability(
  districts: DistrictOutcomePayload[],
  labelLookup: Map<string, string>,
  stateCode: string | null
): DistrictPayloadAvailability {
  const districtsById = new Map(
    districts.map((district) => [normalizeDistrictId(district.district), district] as const)
  );
  const expectedDistrictIds = getExpectedDistrictIds(labelLookup, stateCode);
  const relevantDistrictIds =
    expectedDistrictIds.length > 0 ? expectedDistrictIds : Array.from(districtsById.keys());

  if (relevantDistrictIds.length === 0) {
    return {
      expectedDistrictIds,
      hasCompleteCoverage: false,
      hasCompleteWinnerData: false,
      hasCompleteLoserData: false,
    };
  }

  const hasCompleteCoverage = relevantDistrictIds.every((districtId) =>
    districtsById.has(districtId)
  );
  const hasCompleteWinnerData =
    hasCompleteCoverage &&
    relevantDistrictIds.every(
      (districtId) => typeof districtsById.get(districtId)?.winner_percentage === 'number'
    );
  const hasCompleteLoserData =
    hasCompleteCoverage &&
    relevantDistrictIds.every(
      (districtId) => typeof districtsById.get(districtId)?.loser_percentage === 'number'
    );

  return {
    expectedDistrictIds,
    hasCompleteCoverage,
    hasCompleteWinnerData,
    hasCompleteLoserData,
  };
}
