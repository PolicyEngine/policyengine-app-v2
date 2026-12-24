import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import type { Reform } from '@/types/ingredients/Reform';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';

export const CTC_BASE_PATH = 'gov.irs.credits.ctc.amount.base[0].amount';

/** The report's name in the panel tests, as its user-report association holds it. */
export const OWN_REPORT_TITLE = 'CTC expansion';

/** The name the reader gives the report in "Reform name". */
export const RENAMED_REPORT_TITLE = 'Bigger CTC';

/**
 * The reader's own record of the report the panel adjusts: their
 * user-report association, which a name-only Save renames.
 */
export const OWN_REPORT_RECORD: FlagshipReportRecord = {
  id: '7a7a7a7a-7a7a-4a7a-8a7a-7a7a7a7a7a7a',
  countryId: 'us',
  apiReportId: null,
  reportId: '8b8b8b8b-8b8b-4b8b-8b8b-8b8b8b8b8b8b',
  reportRunId: '9c9c9c9c-9c9c-4c9c-8c9c-9c9c9c9c9c9c',
  title: OWN_REPORT_TITLE,
  sourceNote: 'Federal · Introduced',
  createdAt: '2026-12-01T12:00:00.000Z',
  reformId: null,
};

/** Another of the reader's records, of another report, which a rename of the first leaves alone. */
export const OTHER_REPORT_RECORD: FlagshipReportRecord = {
  ...OWN_REPORT_RECORD,
  id: '6d6d6d6d-6d6d-4d6d-8d6d-6d6d6d6d6d6d',
  reportId: '5e5e5e5e-5e5e-4e5e-8e5e-5e5e5e5e5e5e',
  title: 'SNAP expansion',
};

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
  path: 'gov.hmrc.income_tax.allowances.personal_allowance.amount',
  breadcrumb: 'HMRC → Income tax → Allowances → Personal allowance',
  unit: 'currency-GBP',
  baselineValue: 12570,
  value: 13000,
};

export const SNAP_LIST_PATH = 'gov.usda.snap.categorical_eligibility';

/**
 * SNAP's categorical eligibility programs, with a law that adds two in
 * 2029: until then, removing TANF non-cash would leave SSI alone, which
 * the model can't calculate, so it stays ticked in a report from before.
 */
export const SNAP_LIST_METADATA = {
  countryId: 'us',
  parameters: {
    [SNAP_LIST_PATH]: {
      parameter: SNAP_LIST_PATH,
      label: 'Categorical eligibility',
      type: 'parameter',
      unit: null,
      values: {
        '2009-01-01': ['ssi', 'is_tanf_non_cash_eligible'],
        '2029-01-01': ['ssi', 'is_tanf_non_cash_eligible', 'tanf', 'state_supplement'],
      },
    },
  },
  variables: {
    ssi: { label: 'SSI' },
    is_tanf_non_cash_eligible: { label: 'Eligibility for TANF non-cash benefit' },
    tanf: { label: 'TANF' },
    state_supplement: { label: 'State supplement' },
  },
  regions: [],
  firstYear: 2024,
  lastYear: 2035,
};

/** A 2029 report that removes the state supplement from the list. */
export const SNAP_LIST_PROVISION_2029: RunReportProvision = {
  path: SNAP_LIST_PATH,
  breadcrumb: 'USDA → SNAP → Categorical eligibility',
  unit: null,
  baselineValue: ['ssi', 'is_tanf_non_cash_eligible', 'tanf', 'state_supplement'],
  value: ['ssi', 'is_tanf_non_cash_eligible', 'tanf'],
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

/**
 * Checks that each element comes after the one before it in the page, and
 * outside it: an element inside the one before it doesn't count as after it.
 */
export function expectEachAfterThePrevious(elements: Element[]): void {
  const nameOf = (element: Element) =>
    element.textContent || element.getAttribute('aria-label') || element.tagName;
  elements.slice(1).forEach((element, index) => {
    const previous = elements[index];
    const position = previous.compareDocumentPosition(element);
    if (!(position & Node.DOCUMENT_POSITION_FOLLOWING)) {
      throw new Error(`Expected "${nameOf(element)}" to come after "${nameOf(previous)}"`);
    }
    if (position & Node.DOCUMENT_POSITION_CONTAINED_BY) {
      throw new Error(`Expected "${nameOf(element)}" to be outside "${nameOf(previous)}"`);
    }
  });
}
