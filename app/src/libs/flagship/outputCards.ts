import type { components } from '@/api/publicApi/schema';
import type { V2ReportItem } from '@/api/v2Reports';
import { capitalizeFirst } from '@/utils/parameterLabels';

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
  household_changes: 'What changes',
  household_net_income: 'Net income',
  household_inputs: 'Household inputs',
  household_earnings_chart: 'Chart across earnings',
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
  household_result: 270,
  household_changes: 420,
  household_net_income: 330,
  household_inputs: 760,
  household_earnings_chart: CHART_CARD_HEIGHT,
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

/** The cards about a household that a page of this report can show, in their order; without a reform, nothing changes. */
const householdCardKeys = (report: Pick<V2ReportItem, 'reform_simulation'>): OutputCardKey[] => [
  'household_result',
  ...(report.reform_simulation ? (['household_changes'] as const) : []),
  'household_net_income',
  'household_inputs',
];

/** The titles that depend on the report, as the household report's page names them. */
function titlesFor(
  report: Pick<V2ReportItem, 'reform_simulation'>
): Partial<Record<OutputCardKey, string>> {
  return {
    household_result: report.reform_simulation ? 'Household impact' : 'Household net income',
  };
}

/** The cards that a published page can show for this report, in their standard order. */
export function outputCardsFor(report: V2ReportItem, countryId: string): OutputCard[] {
  const dynamics: OutputCardKey[] =
    report.baseline_simulation?.dynamic_id || report.reform_simulation?.dynamic_id
      ? ['dynamics']
      : [];
  if (report.kind === 'household') {
    return cards(report, [...householdCardKeys(report), 'reform_changes', ...dynamics]);
  }
  return cards(report, [
    'reform_changes',
    ...dynamics,
    ...(report.kind === 'budget_window'
      ? (['all_years', 'budget_by_year'] as const)
      : [...ECONOMY_CARDS, ...(countryId === 'uk' ? WEALTH_CARDS : [])]),
  ]);
}

function cards(report: V2ReportItem, keys: readonly OutputCardKey[]): OutputCard[] {
  const titles = titlesFor(report);
  return keys.map((key) => ({ key, title: titles[key] ?? OUTPUT_CARD_TITLES[key] }));
}

const titleOfHousehold = (title: string, household: CardHousehold | null | undefined) =>
  household ? `${title}: ${household.name}` : title;

/**
 * The cards of a society-wide report's households, each titled with its
 * household's name. The policy and the dynamics are the report's own, which
 * has a card of each.
 */
export function linkedHouseholdCards(
  households: readonly CardHousehold[],
  report: V2ReportItem
): OutputCard[] {
  return households.flatMap((household) =>
    cards(report, householdCardKeys(report)).map(({ key, title }) => ({
      key,
      title: titleOfHousehold(title, household),
      household,
    }))
  );
}

/** A card as a page's `content` names it. */
type CardOfPage = Pick<components['schemas']['OutputBlockItem'], 'output' | 'household' | 'chart'>;

/** Variables by name, with the label of each, as the model's metadata has them. */
type LabelledVariables = Record<string, { label?: string | null } | undefined>;

/** What a chart of this variable across earnings is of: "Marginal tax rates", or the variable's label. */
export function chartedAmountLabel(variable: string, variables: LabelledVariables): string {
  return variable === 'marginal_tax_rate'
    ? 'Marginal tax rates'
    : capitalizeFirst(variables[variable]?.label || variable);
}

/**
 * A card's title, as its page and its editor show it: which amount a chart
 * across earnings is of, and whose household a card of a society-wide report
 * is about. A card that this app doesn't have is called by its key.
 */
export function outputCardTitle(
  { output, household, chart }: CardOfPage,
  report: Pick<V2ReportItem, 'reform_simulation'>,
  variables: LabelledVariables
): string {
  const key = output as OutputCardKey;
  if (key === 'household_earnings_chart' && chart) {
    const amount = chartedAmountLabel(chart.variable, variables);
    return titleOfHousehold(
      chart.variable === 'marginal_tax_rate' ? amount : `${amount} across earnings`,
      household
    );
  }
  return titleOfHousehold(
    titlesFor(report)[key] ?? (OUTPUT_CARD_TITLES as Record<string, string>)[output] ?? output,
    household
  );
}

/**
 * Whether a page of this report draws the card: one that `outputCardsFor`
 * offers; on a society-wide report's page, a household's own cards; and a
 * chart across earnings of either.
 */
export function drawsCard(card: CardOfPage, report: V2ReportItem, countryId: string): boolean {
  const key = card.output as OutputCardKey;
  // A household report's page is about one household, which its cards don't name.
  const namesHousehold = report.kind !== 'household';
  if (key === 'household_earnings_chart') {
    return !!card.chart && !!card.household === namesHousehold;
  }
  if (card.household) {
    return namesHousehold && householdCardKeys(report).includes(key);
  }
  return outputCardsFor(report, countryId).some((offered) => offered.key === key);
}
