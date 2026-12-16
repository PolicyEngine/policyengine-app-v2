import { isCountyInState } from '@/libs/usCounties';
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

/**
 * Whether the builder offers the SPM geography choice: for a US household,
 * once model information has loaded, when the model has SPM thresholds or the
 * household already has a choice to show.
 */
export function offersSPMGeographyChoice(
  household: Household,
  metadata?: SPMModelMetadata
): boolean {
  return (
    getModelMetadataError(household.countryId, metadata) === null &&
    household.countryId === 'us' &&
    (metadata?.spm?.available === true || Boolean(household.spm))
  );
}

/**
 * Builder readiness only: the API resolves county availability and SPM
 * dependencies. With local thresholds, each household needs a five-digit
 * county code, in its state when it has one (the builder's county list offers
 * only those). A household saved with a county and no state is taken as it
 * was before the list: the model then uses its own default state.
 */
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
    const hasCounty = (key: string) => {
      const state = household.getGroupVariableAtYear('households', key, 'state_name', year);
      const county = String(
        household.getGroupVariableAtYear('households', key, 'county_fips', year) ?? ''
      );
      return typeof state === 'string' && state
        ? isCountyInState(county, state)
        : /^\d{5}$/.test(county);
    };
    if (!groups.length || groups.some(({ key }) => !hasCounty(key))) {
      return 'Choose your state and county to use a local poverty threshold.';
    }
  }
  return null;
}
