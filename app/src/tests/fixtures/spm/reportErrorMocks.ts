export const SPM_YEAR_ERROR = {
  code: 'SPM_YEAR_UNAVAILABLE',
  message: 'Year 2026 is unavailable in the selected SPM artifact. Select a supported year.',
} as const;

export const CORRECTIVE_SPM_ERRORS = [
  {
    code: 'SPM_SETTINGS_INVALID',
    message: 'The selected SPM artifact is unavailable. Update the household SPM settings.',
  },
  {
    code: 'SPM_GEOGRAPHY_REQUIRED',
    message: 'Select national thresholds or provide an explicit county FIPS.',
  },
  {
    code: 'SPM_GEOGRAPHY_UNAVAILABLE',
    message: 'County 06037 is unavailable in the selected SPM artifact.',
  },
  {
    code: 'SPM_COMPOSITION_REQUIRED',
    message: 'Provide adult composition for the household before calculating SPM.',
  },
  SPM_YEAR_ERROR,
] as const;

export const OTHER_CALCULATION_ERROR = 'The policy service is temporarily unavailable.';
