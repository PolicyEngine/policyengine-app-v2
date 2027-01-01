/**
 * Shared utilities for inequality impact chart title and CSV export.
 */

import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { relativeChange } from '@/components/flagship/report/charts/relativeChange';
import type { CsvData } from '@/utils/chartUtils';

/** The inequality chart's measures, in its order, with the names under their bars. */
export const INEQUALITY_MEASURES = [
  { name: 'Gini index', key: 'gini' },
  { name: 'Top 10% share', key: 'top_10_pct_share' },
  { name: 'Top 1% share', key: 'top_1_pct_share' },
] as const;

/** Each measure's values and its change, reform / baseline − 1; null for a measure that is zero before. */
export function inequalityChanges(output: SocietyWideReportOutput) {
  return INEQUALITY_MEASURES.map(({ name, key }) => {
    const impact = output.inequality[key];
    return { name, ...impact, change: relativeChange(impact.reform, impact.baseline) };
  });
}

export function getInequalityCsvRows(output: SocietyWideReportOutput): CsvData {
  const metrics = [
    ['Gini index', output.inequality.gini],
    ['Top 10% share', output.inequality.top_10_pct_share],
    ['Top 1% share', output.inequality.top_1_pct_share],
  ] as const;

  return [
    ['Metric', 'Baseline', 'Reform', 'Change'],
    ...metrics.map(([label, impact]) => [
      label,
      impact.baseline,
      impact.reform,
      impact.baseline === 0 ? null : impact.reform / impact.baseline - 1,
    ]),
  ];
}
