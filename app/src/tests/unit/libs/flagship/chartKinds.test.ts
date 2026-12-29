import { describe, expect, test } from 'vitest';
import { chartKindGroups } from '@/libs/flagship/chartKinds';
import { v2EconomyReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';

const titlesOf = (...request: Parameters<typeof chartKindGroups>) =>
  chartKindGroups(...request).map(({ label, kinds }) => [label, kinds.map(({ title }) => title)]);

const HOUSEHOLD_CHARTS = ['Marginal tax rates', 'Chart across earnings'];

describe('chartKindGroups', () => {
  test("given a household report then its groups are the household's and the policy's", () => {
    expect(titlesOf(householdReportItem(), 'us', { withHouseholds: true })).toEqual([
      [
        'Household',
        ['Household impact', 'What changes', 'Net income', 'Household inputs', ...HOUSEHOLD_CHARTS],
      ],
      ['Policy', ['Policy changes']],
    ]);
  });

  test('given a society-wide report without a reform then no kind is of what changes', () => {
    const report = v2EconomyReport({ reform_simulation: null });

    expect(titlesOf(report, 'us', { withHouseholds: true })[1]).toEqual([
      'Household',
      ['Household net income', 'Net income', 'Household inputs', ...HOUSEHOLD_CHARTS],
    ]);
    expect(titlesOf(report, 'us', { withHouseholds: false }).map(([label]) => label)).toEqual([
      'Society-wide',
      'Policy',
    ]);
  });
});
