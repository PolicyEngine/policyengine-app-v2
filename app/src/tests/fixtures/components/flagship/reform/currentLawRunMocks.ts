import type { ReportToChange } from '@/libs/flagship/reportToChange';
import type { Reform } from '@/types/ingredients/Reform';

/** Fixtures for Build's run of current law alone. */

/** A change to a parameter that `seedDeductionMetadata` gives the model. */
export const EXEMPTION_CHANGE = {
  path: 'gov.irs.income.exemption.amount',
  breadcrumb: 'IRS → Income → Exemption → Amount',
  unit: 'currency-USD',
  baselineValue: 5000,
  value: 6000,
};

/** The same parameter, added to the draft and left at current law. */
export const EXEMPTION_AT_CURRENT_LAW = {
  ...EXEMPTION_CHANGE,
  value: EXEMPTION_CHANGE.baselineValue,
};

/** A saved reform that makes that change. */
export const SAVED_REFORM: Reform & { id: string } = {
  id: 'rf-exemption',
  countryId: 'us',
  label: 'Larger exemption',
  parameters: [
    {
      name: EXEMPTION_CHANGE.path,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: EXEMPTION_CHANGE.value }],
    },
  ],
  baseline: 'current-law',
  provenance: { source: 'manual' },
};

/** The same reform, archived by its owner. */
export const ARCHIVED_REFORM: Reform = { ...SAVED_REFORM, archived: true };

/** The person's own nationwide report of current law alone, as Edit in Build opens it. */
export const REPORT_OF_CURRENT_LAW: ReportToChange = {
  id: '7a7a7a7a-7a7a-4a7a-8a7a-7a7a7a7a7a7a',
  link: '7a7a7a7a-7a7a-4a7a-8a7a-7a7a7a7a7a7a',
  name: 'Current law',
  reformId: null,
  parameters: [],
};
