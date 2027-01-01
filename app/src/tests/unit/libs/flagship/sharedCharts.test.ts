import { describe, expect, test } from 'vitest';
import type { V2ReportItem } from '@/api/v2Reports';
import {
  chartPicturePath,
  offersSharedChart,
  parseSharedChart,
  SHARED_CHARTS,
  sharedChartLink,
  sharedChartTitle,
  sharedChartValue,
} from '@/libs/flagship/sharedCharts';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2FinishedBudgetWindowReport,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { ASSOCIATION_IDS } from '@/tests/fixtures/api/v2UserMocks';

const CALIFORNIA_REPORT = v2EconomyReport();
const NATIONWIDE_REPORT = v2EconomyReport({ region_code: 'us' });
const CALIFORNIA_DISTRICT_REPORT = v2EconomyReport({
  region_code: 'congressional_district/CA-01',
});
const UK_REPORT = v2EconomyReport({ country_id: 'uk', region_code: 'uk' });
const UK_CONSTITUENCY_REPORT = v2EconomyReport({
  country_id: 'uk',
  region_code: 'constituency/Aldershot',
});
const WINDOW_REPORT = v2FinishedBudgetWindowReport();
/** The window's second year, as API v2 answers it with `?year=`. */
const WINDOW_SECOND_YEAR = v2EconomyReport({ id: WINDOW_REPORT.id, year: 2027 });
const REFORM_HOUSEHOLD = householdReportItem();
const ONE_POLICY_HOUSEHOLD = householdReportItem('succeeded', { reform: false });

/** The chart that `value` names; the test fails when it names none. */
function chartOf(value: string) {
  const chart = parseSharedChart(value);
  if (!chart) {
    throw new Error(`"${value}" names no chart`);
  }
  return chart;
}

const offers = (report: V2ReportItem, countryId: string, value: string) =>
  offersSharedChart(report, countryId, chartOf(value));

describe('sharedCharts', () => {
  test('given the list of shared charts then it names the tab each is on', () => {
    const tabs = Object.fromEntries(
      Object.entries(SHARED_CHARTS).map(([card, { tab }]) => [card, tab])
    );

    expect(tabs).toEqual({
      budgetary_impact: 'economy',
      income_change_by_decile: 'economy',
      winners_and_losers: 'economy',
      poverty_impact: 'economy',
      inequality_impact: 'economy',
      income_change_by_wealth_decile: 'economy',
      winners_and_losers_by_wealth_decile: 'economy',
      budget_by_year: 'economy',
      districts_map: 'districts',
      local_areas_map: 'districts',
      household_result: null,
    });
  });

  test.each([
    ['winners_and_losers', 'winners_and_losers', [], null],
    ['winners_and_losers.2028', 'winners_and_losers', [], 2028],
    ['budget_by_year.2026', 'budget_by_year', [], 2026],
    ['income_change_by_decile.relative', 'income_change_by_decile', ['relative'], null],
    ['poverty_impact.deep.by-gender', 'poverty_impact', ['deep', 'by-gender'], null],
    ['poverty_impact.regular.by-race.2027', 'poverty_impact', ['regular', 'by-race'], 2027],
    ['districts_map.hex.winner-pct', 'districts_map', ['hex', 'winner-pct'], null],
    [
      'local_areas_map.local-authorities.geographic.relative',
      'local_areas_map',
      ['local-authorities', 'geographic', 'relative'],
      null,
    ],
    ['household_result.summary', 'household_result', ['summary'], null],
    [
      'household_result.earnings-variation.both.CB_HITC',
      'household_result',
      ['earnings-variation', 'both', 'CB_HITC'],
      null,
    ],
    [
      'household_result.earnings-variation.absolute.household_net_income',
      'household_result',
      ['earnings-variation', 'absolute', 'household_net_income'],
      null,
    ],
    [
      'household_result.marginal-tax-rates.difference',
      'household_result',
      ['marginal-tax-rates', 'difference'],
      null,
    ],
  ])(
    'given "%s" then it is read as its card, positions and year, and written back the same',
    (value, card, positions, year) => {
      expect(parseSharedChart(value)).toEqual({ card, positions, year });
      expect(sharedChartValue(chartOf(value))).toBe(value);
    }
  );

  test.each([
    ['nothing', ''],
    ['no value', null],
    ['an unknown card', 'cliff_impact'],
    ['a property every object has', 'constructor'],
    ['a card without its position', 'poverty_impact'],
    ['a card without its last position', 'poverty_impact.deep'],
    ['a position the card lacks', 'poverty_impact.deep.by-state'],
    ['a chart the page never shows', 'poverty_impact.deep.by-race'],
    ['an inherited property as a position', 'poverty_impact.constructor.by-age'],
    ['positions in another order', 'poverty_impact.by-gender.deep'],
    ['a position too many', 'winners_and_losers.absolute'],
    ['a year of three digits', 'winners_and_losers.202'],
    ['two years', 'winners_and_losers.2027.2028'],
    ['a trailing full stop', 'winners_and_losers.'],
    ['capitals', 'Winners_and_losers'],
    ['spaces', ' winners_and_losers'],
    ['a new line', 'winners_and_losers\n'],
    ["a variable that isn't a name", 'household_result.earnings-variation.both.Net-income'],
    ['a year before the variable', 'household_result.earnings-variation.both.2026'],
    ['no variable', 'household_result.earnings-variation.both'],
    ['a path', 'winners_and_losers/../../account'],
  ])('given %s then it names no chart', (_what, value) => {
    expect(parseSharedChart(value)).toBeNull();
  });

  test.each<[string, V2ReportItem, string, string, boolean]>([
    ['a US report', CALIFORNIA_REPORT, 'us', 'winners_and_losers', true],
    ['a US report', CALIFORNIA_REPORT, 'us', 'poverty_impact.regular.by-race', true],
    ['a US report', CALIFORNIA_REPORT, 'us', 'income_change_by_wealth_decile.absolute', false],
    ['a US report', CALIFORNIA_REPORT, 'us', 'household_result.summary', false],
    ['a US report', CALIFORNIA_REPORT, 'us', 'budget_by_year.2026', false],
    ['a US report', CALIFORNIA_REPORT, 'us', 'winners_and_losers.2028', false],
    ['a state report', CALIFORNIA_REPORT, 'us', 'districts_map.hex.absolute', true],
    ['a nationwide report', NATIONWIDE_REPORT, 'us', 'districts_map.hex.absolute', true],
    [
      "a district's report",
      CALIFORNIA_DISTRICT_REPORT,
      'us',
      'districts_map.geographic.absolute',
      false,
    ],
    ['a US report', NATIONWIDE_REPORT, 'us', 'local_areas_map.constituencies.hex.absolute', false],
    ['a UK report', UK_REPORT, 'uk', 'income_change_by_wealth_decile.absolute', true],
    ['a UK report', UK_REPORT, 'uk', 'winners_and_losers_by_wealth_decile', true],
    ['a UK report', UK_REPORT, 'uk', 'poverty_impact.regular.by-race', false],
    ['a UK report', UK_REPORT, 'uk', 'districts_map.hex.absolute', false],
    ['a UK report', UK_REPORT, 'uk', 'local_areas_map.constituencies.hex.absolute', true],
    [
      "a constituency's report",
      UK_CONSTITUENCY_REPORT,
      'uk',
      'local_areas_map.constituencies.hex.absolute',
      false,
    ],
    ['a report over several years', WINDOW_REPORT, 'us', 'budget_by_year.2028', true],
    ['a report over several years', WINDOW_REPORT, 'us', 'budget_by_year.2029', false],
    ['a report over several years', WINDOW_REPORT, 'us', 'budget_by_year', false],
    ['a report over several years', WINDOW_REPORT, 'us', 'winners_and_losers.2027', false],
    ["that report's second year", WINDOW_SECOND_YEAR, 'us', 'winners_and_losers.2027', true],
    ["that report's second year", WINDOW_SECOND_YEAR, 'us', 'winners_and_losers.2028', false],
    ['a household report', REFORM_HOUSEHOLD, 'us', 'household_result.summary', true],
    [
      'a household report',
      REFORM_HOUSEHOLD,
      'us',
      'household_result.earnings-variation.relative.eitc',
      true,
    ],
    ['a household report', REFORM_HOUSEHOLD, 'us', 'winners_and_losers', false],
    ['a household report', REFORM_HOUSEHOLD, 'us', 'household_result.summary.2026', false],
    ['one without a reform', ONE_POLICY_HOUSEHOLD, 'us', 'household_result.net-income', true],
    ['one without a reform', ONE_POLICY_HOUSEHOLD, 'us', 'household_result.summary', false],
    [
      'one without a reform',
      ONE_POLICY_HOUSEHOLD,
      'us',
      'household_result.earnings-variation.both.eitc',
      true,
    ],
    [
      'one without a reform',
      ONE_POLICY_HOUSEHOLD,
      'us',
      'household_result.earnings-variation.absolute.eitc',
      false,
    ],
    [
      'one without a reform',
      ONE_POLICY_HOUSEHOLD,
      'us',
      'household_result.marginal-tax-rates.difference',
      false,
    ],
  ])(
    'given %s then whether it has the chart is known (%#)',
    (_what, report, country, value, has) => {
      expect(offers(report, country, value)).toBe(has);
    }
  );

  test("given a run that hasn't finished then the report has no chart to share yet", () => {
    expect(offers(v2RunningEconomyReport(), 'us', 'winners_and_losers')).toBe(false);
  });

  test.each<[V2ReportItem, string, string]>([
    [CALIFORNIA_REPORT, 'winners_and_losers', 'Winners and losers'],
    [CALIFORNIA_REPORT, 'poverty_impact.deep.by-gender', 'Poverty impact: deep poverty, by gender'],
    [
      CALIFORNIA_REPORT,
      'poverty_impact.regular.by-race',
      'Poverty impact: regular poverty, by race',
    ],
    [UK_REPORT, 'poverty_impact.regular.by-age', 'Poverty impact: relative poverty, by age'],
    [UK_REPORT, 'poverty_impact.deep.by-gender', 'Poverty impact: absolute poverty, by gender'],
    [
      CALIFORNIA_REPORT,
      'districts_map.hex.winner-pct',
      'Congressional districts: people gaining income',
    ],
    [
      UK_REPORT,
      'local_areas_map.local-authorities.geographic.relative',
      'Local authorities: relative income change',
    ],
    [WINDOW_REPORT, 'budget_by_year.2028', 'Budget window'],
    [REFORM_HOUSEHOLD, 'household_result.summary', 'Household impact'],
    [
      REFORM_HOUSEHOLD,
      'household_result.earnings-variation.both.household_net_income',
      'Household impact: varying earnings',
    ],
    [
      REFORM_HOUSEHOLD,
      'household_result.marginal-tax-rates.difference',
      'Household impact: marginal tax rates, difference',
    ],
    [ONE_POLICY_HOUSEHOLD, 'household_result.net-income', 'Household net income'],
  ])(
    'given a chart then its title says which it is and how it is set (%#)',
    (report, value, title) => {
      expect(sharedChartTitle(report, chartOf(value))).toBe(title);
    }
  );

  test('given a chart then its link is the report’s own, at the chart’s tab, and names no run', () => {
    expect(
      sharedChartLink({
        origin: 'https://app.policyengine.org',
        countryId: 'us',
        link: ASSOCIATION_IDS.REPORT,
        runId: null,
        chart: chartOf('poverty_impact.deep.by-gender'),
      })
    ).toBe(
      `https://app.policyengine.org/us/report/${ASSOCIATION_IDS.REPORT}?tab=economy&chart=poverty_impact.deep.by-gender`
    );
  });

  test.each([
    ['household_result.net-income', 'net-income'],
    ['household_result.earnings-variation.relative.eitc', 'earnings-variation'],
    ['household_result.marginal-tax-rates.both', 'marginal-tax-rates'],
  ])("given the household's output %s then its link opens the tab of that output", (value, tab) => {
    expect(
      sharedChartLink({
        origin: 'https://app.policyengine.org',
        countryId: 'us',
        link: ASSOCIATION_IDS.REPORT,
        runId: null,
        chart: chartOf(value),
      })
    ).toBe(
      `https://app.policyengine.org/us/report/${ASSOCIATION_IDS.REPORT}?tab=${tab}&chart=${value}`
    );
  });

  test('given a run to name then the link ends with it', () => {
    expect(
      sharedChartLink({
        origin: 'https://app.policyengine.org',
        countryId: 'us',
        link: V2_ECONOMY_REPORT_ID,
        runId: V2_REPORT_RUN_ID,
        chart: chartOf('household_result.summary'),
      })
    ).toBe(
      `https://app.policyengine.org/us/report/${V2_ECONOMY_REPORT_ID}?chart=household_result.summary&run=${V2_REPORT_RUN_ID}`
    );
  });

  test("given a chart then its picture's address names the base report and the run", () => {
    expect(
      chartPicturePath({
        countryId: 'us',
        reportId: V2_ECONOMY_REPORT_ID,
        runId: V2_REPORT_RUN_ID,
        chart: chartOf('winners_and_losers'),
      })
    ).toBe(`/us/chart-picture/${V2_ECONOMY_REPORT_ID}/${V2_REPORT_RUN_ID}/winners_and_losers`);
  });
});
