import { describe, expect, test } from 'vitest';
import {
  linkedHouseholdCards,
  OUTPUT_CARD_HEIGHTS,
  outputCardsFor,
} from '@/libs/flagship/outputCards';
import {
  v2BudgetWindowReport,
  v2EconomyReport,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_DYNAMIC_ID } from '@/tests/fixtures/api/savedDynamicMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  cardHousehold,
  NAMED_HOUSEHOLD,
  UNNAMED_HOUSEHOLD,
} from '@/tests/fixtures/pages/flagship/publishReportHouseholdMocks';

const ECONOMY_CARDS = [
  'reform_changes',
  'headline_numbers',
  'budgetary_impact',
  'income_change_by_decile',
  'winners_and_losers',
  'poverty_impact',
  'inequality_impact',
];
const WEALTH_CARDS = ['income_change_by_wealth_decile', 'winners_and_losers_by_wealth_decile'];
const BUDGET_WINDOW_CARDS = ['reform_changes', 'all_years', 'budget_by_year'];
const HOUSEHOLD_CARDS = [
  'household_result',
  'household_changes',
  'household_net_income',
  'household_inputs',
  'reform_changes',
];

const keysFor = (...request: Parameters<typeof outputCardsFor>) =>
  outputCardsFor(...request).map((card) => card.key);

describe('outputCardsFor', () => {
  test('given a US economy report then its cards are in the standard order', () => {
    expect(keysFor(v2EconomyReport(), 'us')).toEqual(ECONOMY_CARDS);
  });

  test('given a UK economy report then it has the two cards by wealth last', () => {
    expect(keysFor(v2EconomyReport({ country_id: 'uk' }), 'uk')).toEqual([
      ...ECONOMY_CARDS,
      ...WEALTH_CARDS,
    ]);
  });

  test('given a report over several years then it has the cards by year', () => {
    expect(keysFor(v2BudgetWindowReport(), 'us')).toEqual(BUDGET_WINDOW_CARDS);
  });

  test('given a household report then it has the household cards', () => {
    expect(keysFor(householdReportItem(), 'us')).toEqual(HOUSEHOLD_CARDS);
  });

  test('given a dynamic on the reform alone then the economy cards have the dynamics second', () => {
    const report = v2EconomyReport({
      reform_simulation: v2Simulation({ dynamic_id: V2_DYNAMIC_ID }),
    });

    expect(keysFor(report, 'us').slice(0, 3)).toEqual([
      'reform_changes',
      'dynamics',
      'headline_numbers',
    ]);
  });

  test('given a dynamic then the cards of a report over several years have the dynamics second', () => {
    const report = v2BudgetWindowReport({
      baseline_simulation: v2Simulation({ dynamic_id: V2_DYNAMIC_ID }),
    });

    expect(keysFor(report, 'us')).toEqual([
      'reform_changes',
      'dynamics',
      'all_years',
      'budget_by_year',
    ]);
  });

  test('given a dynamic on a household report without a reform then the dynamics come last, and no card is of changes', () => {
    const { baseline_simulation: baseline, ...withoutReform } = householdReportItem('succeeded', {
      reform: false,
    });
    const report = {
      ...withoutReform,
      baseline_simulation: { ...baseline!, dynamic_id: V2_DYNAMIC_ID },
    };

    expect(keysFor(report, 'us')).toEqual([
      ...HOUSEHOLD_CARDS.filter((key) => key !== 'household_changes'),
      'dynamics',
    ]);
  });

  test('given any report then every card has a title and a height to load at', () => {
    const cards = [
      ...outputCardsFor(
        v2EconomyReport({ reform_simulation: v2Simulation({ dynamic_id: V2_DYNAMIC_ID }) }),
        'uk'
      ),
      ...outputCardsFor(v2BudgetWindowReport(), 'us'),
      ...outputCardsFor(householdReportItem(), 'us'),
    ];

    expect(cards).toHaveLength(
      ECONOMY_CARDS.length +
        WEALTH_CARDS.length +
        1 +
        BUDGET_WINDOW_CARDS.length +
        HOUSEHOLD_CARDS.length
    );
    cards.forEach((card) => {
      expect(card.title).not.toBe('');
      expect(OUTPUT_CARD_HEIGHTS[card.key]).toBeGreaterThan(0);
    });
  });
});

describe('linkedHouseholdCards', () => {
  const households = [cardHousehold(NAMED_HOUSEHOLD), cardHousehold(UNNAMED_HOUSEHOLD)];

  test('given linked households then each has its three cards, titled with its name', () => {
    const cards = linkedHouseholdCards(households, v2EconomyReport());

    expect(cards.map(({ key, title, household }) => [key, title, household])).toEqual([
      ['household_result', 'Household impact: Rivera family', households[0]],
      ['household_net_income', 'Net income: Rivera family', households[0]],
      ['household_inputs', 'Household inputs: Rivera family', households[0]],
      ['household_result', 'Household impact: Household 2', households[1]],
      ['household_net_income', 'Net income: Household 2', households[1]],
      ['household_inputs', 'Household inputs: Household 2', households[1]],
    ]);
    expect(
      linkedHouseholdCards(households, v2EconomyReport({ reform_simulation: null })).map(
        ({ title }) => title
      )
    ).toContain('Household net income: Rivera family');
  });
});
