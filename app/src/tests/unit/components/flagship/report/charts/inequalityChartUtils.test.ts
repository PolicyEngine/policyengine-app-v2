import { describe, expect, test } from 'vitest';
import { inequalityChanges } from '@/components/flagship/report/charts/inequalityChartUtils';
import { REPORT_4332_OUTPUT } from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';

describe('inequalityChanges', () => {
  test('given report 4332 then inequalityChanges gives the three changes InequalityImpactSubPage labels', () => {
    // When
    const changes = inequalityChanges(REPORT_4332_OUTPUT);

    // Then: the names under the bars, and each relative change
    const { gini, top_10_pct_share: top10, top_1_pct_share: top1 } = REPORT_4332_OUTPUT.inequality;
    expect(changes).toEqual([
      { name: 'Gini index', ...gini, change: gini.reform / gini.baseline - 1 },
      { name: 'Top 10% share', ...top10, change: top10.reform / top10.baseline - 1 },
      { name: 'Top 1% share', ...top1, change: top1.reform / top1.baseline - 1 },
    ]);
    expect(changes.map(({ change }) => `${((change ?? 0) * 100).toFixed(4)}%`)).toEqual([
      '-0.0004%',
      '-0.0013%',
      '-0.0011%',
    ]);
  });
});
