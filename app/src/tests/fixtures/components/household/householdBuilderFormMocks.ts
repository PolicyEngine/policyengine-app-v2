/** The text the SPM geography choice's stand-in shows in the builder's tests. */
export const SPM_CHOICE_STAND_IN = 'SPM geography choice';

/** Model information the builder has once it has loaded: a US model with SPM thresholds. */
export const LOADED_US_BUILDER_METADATA = {
  loading: false,
  error: null,
  currentCountry: 'us',
  version: 'test-model-version',
  spm: { available: true },
  entities: {
    person: { plural: 'people', label: 'Person', is_person: true },
    household: { plural: 'households', label: 'Household' },
  },
  variables: {
    county_fips: {
      name: 'county_fips',
      label: 'County FIPS code',
      entity: 'household',
      isInputVariable: true,
      valueType: 'str',
      defaultValue: '',
    },
  },
};
