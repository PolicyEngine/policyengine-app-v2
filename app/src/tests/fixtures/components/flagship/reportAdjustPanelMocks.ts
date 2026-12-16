import type { V3SearchCatalog } from '@/hooks/useV3SearchCatalog';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { createParameterSearchIndex, type ParameterSearchEntry } from '@/libs/parameterSearch';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import type { Reform } from '@/types/ingredients/Reform';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';

export const CTC_BASE_PATH = 'gov.irs.credits.ctc.amount.base[0].amount';
export const SNAP_ALLOTMENT_PATH = 'gov.usda.snap.max_allotment';
export const UK_PERSONAL_ALLOWANCE_PATH =
  'gov.hmrc.income_tax.allowances.personal_allowance.amount';

/**
 * What the Adjust panel's details call the Child Tax Credit's base amount:
 * the parameter's own label, which names each box of its grid ("…, 2027").
 */
export const CTC_BASE_LABEL = 'Child Tax Credit base amount';

/** A report year before the current one: the year picker offers it. */
export const PAST_REPORT_YEAR = '2024';
/** A report year after the first year of a phased reform. */
export const PHASED_REPORT_YEAR = '2027';

/** One Child Tax Credit value from the current year on, as most reports run it. */
export const FLAT_CTC_PROVISION: RunReportProvision = {
  path: CTC_BASE_PATH,
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2500,
};

/** A phased Child Tax Credit: 2,500 in 2026, then 3,000 from 2027 on. */
export const PHASED_CTC_INTERVALS = [
  { startDate: '2026-01-01', endDate: '2026-12-31', value: 2500 },
  { startDate: '2027-01-01', endDate: '2100-12-31', value: 3000 },
];

/** The phased credit as a 2027 report shows it: 3,000 that year. */
export const PHASED_CTC_PROVISION: RunReportProvision = {
  ...FLAT_CTC_PROVISION,
  value: 3000,
  intervals: PHASED_CTC_INTERVALS,
};

const savedReform = (id: string, label: string, values: ValueInterval[]): Reform => ({
  id,
  countryId: 'us',
  label,
  parameters: [{ name: CTC_BASE_PATH, values }],
  baseline: 'current-law',
  provenance: { source: 'manual' },
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
});

/** A saved reform that sets the 2027 value from 2026 on: the same value, other dates. */
export const FLAT_3000_REFORM = savedReform('rf-flat', 'Flat 3000', [
  { startDate: '2026-01-01', endDate: '2100-12-31', value: 3000 },
]);

/** A saved reform with the phased schedule itself. */
export const PHASED_CTC_REFORM = savedReform('rf-phased', 'Phased CTC', PHASED_CTC_INTERVALS);

/** A UK personal allowance raised from £12,570 to £13,000: a UK report's one change. */
export const UK_PERSONAL_ALLOWANCE_PROVISION: RunReportProvision = {
  path: UK_PERSONAL_ALLOWANCE_PATH,
  breadcrumb: 'HMRC → Income tax → Allowances → Personal allowance',
  unit: 'currency-GBP',
  baselineValue: 12570,
  value: 13000,
};

/**
 * The years choices for a UK report from 2026 while the UK model covers
 * 2024 to 2032: every window ends by 2032, so ten years become seven.
 */
export const UK_WINDOW_CHOICES_TO_2032 = [
  '2026 only',
  '2026–2028 · 3 years',
  '2026–2030 · 5 years',
  '2026–2032 · 7 years',
];

/** A ten-year window from 2026, as a report run before the cap could keep it. */
export const TEN_YEAR_WINDOW_FROM_2026 = { startYear: 2026, windowSize: 10 };

const parameter = (path: string, label: string, unit: string, values: Record<string, number>) => ({
  [path]: {
    parameter: path,
    label,
    type: 'parameter',
    unit,
    economy: true,
    household: true,
    values,
  },
});

/**
 * Current law for the panel's US provisions, as the metadata holds it: the
 * Child Tax Credit's base amount at $2,000 and SNAP's maximum allotment at $300.
 */
export const ADJUST_PANEL_US_PARAMETERS = {
  ...parameter(CTC_BASE_PATH, CTC_BASE_LABEL, 'currency-USD', { '2024-01-01': 2000 }),
  ...parameter(SNAP_ALLOTMENT_PATH, 'SNAP maximum allotment', 'currency-USD', {
    '2024-01-01': 300,
  }),
};

/** Current law for the panel's UK provision: a personal allowance of £12,570. */
export const ADJUST_PANEL_UK_PARAMETERS = parameter(
  UK_PERSONAL_ALLOWANCE_PATH,
  'Personal allowance',
  'currency-GBP',
  { '2021-04-06': 12570 }
);

/**
 * Puts the panel's provisions' metadata in the store, with the years the
 * model covers (2024 to 2036 unless given, so every scoring window the panel
 * offers fits) and the regions given.
 */
export function seedAdjustPanelMetadata({
  countryId = 'us',
  regions = [],
  firstYear = 2024,
  lastYear = 2036,
}: {
  countryId?: 'us' | 'uk';
  regions?: Array<{ name: string; label: string; type: string }>;
  firstYear?: number;
  lastYear?: number;
} = {}) {
  seedMetadata({
    countryId,
    parameters: countryId === 'uk' ? ADJUST_PANEL_UK_PARAMETERS : ADJUST_PANEL_US_PARAMETERS,
    regions,
    firstYear,
    lastYear,
  });
}

const searchEntry = (path: string, breadcrumb: string): ParameterSearchEntry => ({
  path,
  label: breadcrumb.split(' → ').pop() ?? path,
  breadcrumb,
  unit: path.startsWith('gov.hmrc') ? 'currency-GBP' : 'currency-USD',
  description: null,
  isContrib: false,
  stateCode: null,
});

/**
 * The search catalog's entries for the panel's provisions. No other member
 * of the Child Tax Credit's base amount is among them, so its row stands alone.
 */
const ADJUST_PANEL_SEARCH_ENTRIES = [
  searchEntry(CTC_BASE_PATH, FLAT_CTC_PROVISION.breadcrumb),
  searchEntry(SNAP_ALLOTMENT_PATH, 'USDA → SNAP → Maximum allotment'),
  searchEntry(UK_PERSONAL_ALLOWANCE_PATH, UK_PERSONAL_ALLOWANCE_PROVISION.breadcrumb),
];

/** The parameter search catalog as `useV3SearchCatalog` answers once it is in. */
export const READY_ADJUST_PANEL_SEARCH_CATALOG: V3SearchCatalog = {
  status: 'ready',
  message: null,
  retry: () => undefined,
  entries: ADJUST_PANEL_SEARCH_ENTRIES,
  index: createParameterSearchIndex(ADJUST_PANEL_SEARCH_ENTRIES),
  entriesByPath: new Map(ADJUST_PANEL_SEARCH_ENTRIES.map((entry) => [entry.path, entry])),
  addablePaths: new Set(ADJUST_PANEL_SEARCH_ENTRIES.map((entry) => entry.path)),
  clusters: [],
  labelFor: () => null,
};

/** The message the search catalog's failed request gives. */
export const SEARCH_CATALOG_FAILURE = 'Could not load the parameter search file';

/** The parameter search catalog after its request failed, asking again with `retry`. */
export function failedAdjustPanelSearchCatalog(retry: () => unknown): V3SearchCatalog {
  return {
    ...READY_ADJUST_PANEL_SEARCH_CATALOG,
    status: 'error',
    message: SEARCH_CATALOG_FAILURE,
    retry,
    entries: [],
    entriesByPath: new Map(),
    addablePaths: new Set(),
  };
}

/** A higher standard deduction, left unsaved in Build while a report is open. */
export const UNSAVED_STANDARD_DEDUCTION = {
  path: 'gov.irs.deductions.standard.amount.SINGLE',
  breadcrumb: 'IRS → Deductions → Standard → Amount → SINGLE',
  unit: 'currency-USD',
  baselineValue: 16100,
  value: 18000,
};
