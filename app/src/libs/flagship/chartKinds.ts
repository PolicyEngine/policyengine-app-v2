import type { V2ReportItem } from '@/api/v2Reports';
import {
  chartedAmountLabel,
  householdCardsFor,
  OUTPUT_CARD_TITLES,
  outputCardsFor,
  type OutputCard,
  type OutputCardKey,
} from '@/libs/flagship/outputCards';

/** A kind of chart or table that an author can add to a report's page. */
export interface ChartKind {
  /** Tells it from the other kinds. */
  id: string;
  title: string;
  /** The card that draws it. */
  output: OutputCardKey;
  /** It is about one household, which the author chooses where the report has several. */
  ofHousehold: boolean;
  /** What a chart across earnings is of; the author chooses it for a kind that doesn't say. */
  variable?: string;
}

export interface ChartKindGroup {
  label: string;
  kinds: ChartKind[];
}

/** The cards about what the report compares, in place of what it calculated. */
const POLICY_CARDS: readonly OutputCardKey[] = ['reform_changes', 'dynamics'];

const MARGINAL_TAX_RATES: ChartKind = {
  id: 'marginal_tax_rates',
  title: chartedAmountLabel('marginal_tax_rate', {}),
  output: 'household_earnings_chart',
  ofHousehold: true,
  variable: 'marginal_tax_rate',
};
const CHART_ACROSS_EARNINGS: ChartKind = {
  id: 'household_earnings_chart',
  title: OUTPUT_CARD_TITLES.household_earnings_chart,
  output: 'household_earnings_chart',
  ofHousehold: true,
};

const kindOf =
  (ofHousehold: boolean) =>
  ({ key, title }: OutputCard): ChartKind => ({ id: key, title, output: key, ofHousehold });

/**
 * Every kind of chart and table that a page of this report can have, in the
 * groups that its library lists them in. A society-wide report has those of a
 * household only with a household to draw them of.
 */
export function chartKindGroups(
  report: V2ReportItem,
  countryId: string,
  { withHouseholds }: { withHouseholds: boolean }
): ChartKindGroup[] {
  const cards = outputCardsFor(report, countryId);
  const isPolicyCard = ({ key }: OutputCard) => POLICY_CARDS.includes(key);
  const groups = [
    {
      label: 'Society-wide',
      kinds:
        report.kind === 'household'
          ? []
          : cards.filter((card) => !isPolicyCard(card)).map(kindOf(false)),
    },
    {
      label: 'Household',
      kinds: withHouseholds
        ? [
            ...householdCardsFor(report).map(kindOf(true)),
            MARGINAL_TAX_RATES,
            CHART_ACROSS_EARNINGS,
          ]
        : [],
    },
    { label: 'Policy', kinds: cards.filter(isPolicyCard).map(kindOf(false)) },
  ];
  return groups.filter(({ kinds }) => kinds.length > 0);
}
