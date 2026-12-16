import type { Household } from '@/models/Household';
import type { MetadataState } from '@/types/metadata';

export type SPMModelMetadata = Pick<
  MetadataState,
  'currentCountry' | 'loading' | 'error' | 'version' | 'spm'
>;

export function getModelMetadataError(
  countryId: string,
  metadata?: SPMModelMetadata
): string | null {
  if (metadata?.currentCountry === countryId && metadata.error) {
    return 'Model information could not be loaded. Reload the page to try again before saving or calculating.';
  }
  if (!metadata || metadata.currentCountry !== countryId || metadata.loading || !metadata.version) {
    return 'Wait for model information to load before saving or calculating.';
  }
  return null;
}

/** Builder readiness only: the API resolves county availability and SPM dependencies. */
export function getSPMSelectionError(
  household: Household,
  year: string,
  metadata?: SPMModelMetadata
): string | null {
  const metadataError = getModelMetadataError(household.countryId, metadata);
  if (metadataError) {
    return metadataError;
  }
  if (household.countryId !== 'us') {
    return null;
  }
  if (household.spm && metadata?.spm?.available !== true) {
    return "This version of the model can't use these thresholds.";
  }
  if (!metadata?.spm?.available) {
    return null;
  }
  if (!household.spm) {
    return 'Choose a national or local poverty threshold before calculating.';
  }
  if (household.spm.geography_kind === 'county') {
    const groups = household.getGroups('households');
    if (
      !groups.length ||
      groups.some(
        ({ key }) =>
          !/^\d{5}$/.test(
            String(household.getGroupVariableAtYear('households', key, 'county_fips', year) ?? '')
          )
      )
    ) {
      return "Enter your county's five-digit FIPS code to use a local poverty threshold.";
    }
  }
  return null;
}
