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

const placeInput = (name: string, label: string, choices: Record<string, string>) => ({
  name,
  label,
  entity: 'household',
  isInputVariable: true,
  valueType: 'Enum',
  possibleValues: Object.entries(choices).map(([value, choice]) => ({ value, label: choice })),
});

/** The same model information, with a State list of two states. */
export const US_BUILDER_METADATA_WITH_STATES = {
  ...LOADED_US_BUILDER_METADATA,
  variables: {
    ...LOADED_US_BUILDER_METADATA.variables,
    state_name: placeInput('state_name', 'State', { CA: 'California', NY: 'New York' }),
  },
};

/** Model information for a UK household, with its three place lists. */
export const UK_BUILDER_METADATA_WITH_PLACES = {
  loading: false,
  error: null,
  currentCountry: 'uk',
  version: 'test-model-version',
  entities: LOADED_US_BUILDER_METADATA.entities,
  variables: {
    region: placeInput('region', 'Region', { SCOTLAND: 'Scotland', WALES: 'Wales' }),
    local_authority: placeInput('local_authority', 'Local authority', {
      CITY_OF_EDINBURGH: 'City of Edinburgh',
      CARDIFF: 'Cardiff',
    }),
    brma: placeInput('brma', 'Broad Rental Market Area', {
      LOTHIAN: 'Lothian',
      CARDIFF: 'Cardiff',
    }),
  },
};
