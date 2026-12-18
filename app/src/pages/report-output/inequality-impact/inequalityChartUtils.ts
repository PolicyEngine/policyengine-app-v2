/**
 * Shared utilities for inequality impact chart title and CSV export.
 */

import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import type { CsvData } from '@/utils/chartUtils';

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
