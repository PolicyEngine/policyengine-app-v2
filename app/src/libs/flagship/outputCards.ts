import type { components } from '@/api/publicApi/schema';
import type { V2ReportItem } from '@/api/v2Reports';

/** One of a society-wide report's households, as API v2 stores it with a card: its report's run, and its name. */
export type CardHousehold = components['schemas']['CardHouseholdItem'];
/** What a chart across earnings draws, as API v2 stores it: the variable, and the stored calculations. */
export type CardChart = components['schemas']['CardChartItem'];

/** One chart or table of a report that its author can place in a published page. */
export interface OutputCard {
  /** The name API v2 stores for the card in a page's `content`. */
  key: OutputCardKey;
  title: string;
  /** The household the card is about, when it is one of a society-wide report's. */
  household?: CardHousehold;
  /** What a chart across earnings draws. */
  chart?: CardChart;
}

/** Each card's title, by its key, except where the kind of report changes it (`outputCardsFor`). */
export const OUTPUT_CARD_TITLES = {
  reform_changes: 'Policy changes',
  dynamics: 'Model assumptions',
  headline_numbers: 'Headline numbers',
  budgetary_impact: 'Budgetary impact',
  income_change_by_decile: 'Income change by decile',
  winners_and_losers: 'Winners and losers',
  poverty_impact: 'Poverty impact',
  inequality_impact: 'Inequality impact',
  income_change_by_wealth_decile: 'Income change by wealth decile',
  winners_and_losers_by_wealth_decile: 'Winners and losers by wealth decile',
  all_years: 'All years',
  budget_by_year: 'Budget window',
  household_result: 'Household impact',
  household_net_income: 'Net income',
  household_inputs: 'Household inputs',
} as const;

export type OutputCardKey = keyof typeof OUTPUT_CARD_TITLES;

/** A chart with the switches above it, its title and PolicyEngine's mark. */
const CHART_CARD_HEIGHT = 370;
/** A table of a few rows, with its title and PolicyEngine's mark. */
const TABLE_CARD_HEIGHT = 220;

/** Each card's height in pixels while it loads, by its key. */
export const OUTPUT_CARD_HEIGHTS: Record<OutputCardKey, number> = {
  reform_changes: TABLE_CARD_HEIGHT,
  dynamics: TABLE_CARD_HEIGHT,
  headline_numbers: 140,
  budgetary_impact: CHART_CARD_HEIGHT,
  income_change_by_decile: CHART_CARD_HEIGHT,
  winners_and_losers: CHART_CARD_HEIGHT,
  poverty_impact: CHART_CARD_HEIGHT,
  inequality_impact: CHART_CARD_HEIGHT,
  income_change_by_wealth_decile: CHART_CARD_HEIGHT,
  winners_and_losers_by_wealth_decile: CHART_CARD_HEIGHT,
  all_years: 560,
  budget_by_year: 620,
  household_result: 550,
  household_net_income: 330,
  household_inputs: 760,
};

const ECONOMY_CARDS: readonly OutputCardKey[] = [
  'headline_numbers',
  'budgetary_impact',
  'income_change_by_decile',
  'winners_and_losers',
  'poverty_impact',
  'inequality_impact',
];
/** Only the UK's results rank households by wealth. */
const WEALTH_CARDS: readonly OutputCardKey[] = [
  'income_change_by_wealth_decile',
  'winners_and_losers_by_wealth_decile',
];

/** The cards that a published page can show for this report, in their standard order. */
export function outputCardsFor(report: V2ReportItem, countryId: string): OutputCard[] {
  const dynamics: OutputCardKey[] =
    report.baseline_simulation?.dynamic_id || report.reform_simulation?.dynamic_id
      ? ['dynamics']
      : [];
  if (report.kind === 'household') {
    return cards(
      [
        'household_result',
        'household_net_income',
        'household_inputs',
        'reform_changes',
        ...dynamics,
      ],
      {
        // The household report's page has these two names for them.
        household_result: report.reform_simulation ? 'Household impact' : 'Household net income',
        reform_changes: 'Policy',
      }
    );
  }
  return cards([
    'reform_changes',
    ...dynamics,
    ...(report.kind === 'budget_window'
      ? (['all_years', 'budget_by_year'] as const)
      : [...ECONOMY_CARDS, ...(countryId === 'uk' ? WEALTH_CARDS : [])]),
  ]);
}

/** The cards of a society-wide report's households, each titled with its household's name. */
export function linkedHouseholdCards(
  _households: readonly CardHousehold[],
  _report: V2ReportItem
): OutputCard[] {
  return [];
}

function cards(
  keys: readonly OutputCardKey[],
  titles: Partial<Record<OutputCardKey, string>> = {}
): OutputCard[] {
  return keys.map((key) => ({ key, title: titles[key] ?? OUTPUT_CARD_TITLES[key] }));
}
