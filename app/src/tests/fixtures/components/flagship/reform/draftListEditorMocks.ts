import type { DraftProvision, DraftReform } from '@/libs/draftReform';

/** The Child Tax Credit raised to $2,500, as a report's reform holds it. */
export const HELD_CTC_PROVISION: DraftProvision = {
  path: 'gov.irs.credits.ctc.amount.base[0].amount',
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2500,
};

/** SNAP's maximum allotment raised to $350. */
export const HELD_SNAP_PROVISION: DraftProvision = {
  path: 'gov.usda.snap.max_allotment',
  breadcrumb: 'USDA → SNAP → Maximum allotment',
  unit: 'currency-USD',
  baselineValue: 300,
  value: 350,
};

/** A report's reform kept in React state, as the report's Adjust panel keeps it, for 2027. */
export const HELD_DRAFT: DraftReform = {
  countryId: 'us',
  label: 'CTC expansion',
  provisions: [HELD_CTC_PROVISION, HELD_SNAP_PROVISION],
  population: { scope: 'national' },
  source: 'manual',
  year: 2027,
};

/** $3,000 from 2027 on. */
export const CTC_RAISED_FROM_2027 = [
  { startDate: '2027-01-01', endDate: '2100-12-31', value: 3000 },
];
