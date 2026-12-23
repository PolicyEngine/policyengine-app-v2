import type { V2ReportSideValues } from '@/hooks/useV2ReportSideValues';
import type { FlagshipHouseholdRun } from '@/libs/flagship/householdRun';
import type { Household } from '@/models/Household';
import type { HouseholdReproduction } from '@/utils/reproducibilityCode';

/** Stand-in until the change: no blocks. */
export function householdReproductions(_input: {
  countryId: string;
  run: FlagshipHouseholdRun;
  household: Household;
  sides: V2ReportSideValues;
  hasReform: boolean;
}): HouseholdReproduction[] {
  return [];
}
