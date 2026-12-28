import type { Reform } from '@/types/ingredients/Reform';
import type { Parameter } from '@/types/subIngredients/parameter';

/** The child tax credit at $3,600 from 2026 on: the values the matched reforms set. */
export const CTC_TO_3600: Parameter[] = [
  {
    name: 'gov.irs.credits.ctc.amount.base[0].amount',
    values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3600 }],
  },
];

export const ARCHIVED_REFORM_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
export const LISTED_REFORM_ID = 'aaaaaaaa-0000-4000-8000-000000000002';

/** A saved reform setting the CTC to $3,600, listed unless `archived` says otherwise. */
export function savedCtcReform(overrides: Partial<Reform> = {}): Reform {
  return {
    id: LISTED_REFORM_ID,
    countryId: 'us',
    label: 'CTC to $3,600',
    parameters: CTC_TO_3600,
    baseline: 'current-law',
    provenance: { source: 'manual' },
    ...overrides,
  };
}
