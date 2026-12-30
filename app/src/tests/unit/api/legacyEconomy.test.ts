import { expect, test } from 'vitest';
import { economyReportState, type V2EconomyReportItem } from '@/api/v2Reports';
import { reportMetrics } from '@/components/flagship/ReportContents';
import { mockReportOutput } from '@/tests/fixtures/adapters/reportMocks';
import { v2EconomyReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { MOCK_UK_REPORT_OUTPUT_WITH_LA } from '@/tests/fixtures/pages/local-authority/localAuthorityComponentMocks';

test.each([
  'budget.state_tax_revenue_impact',
  'budget.households',
  'budget.tax_revenue_impact',
  'budget.benefit_spending_impact',
  'budget.budgetary_impact',
  'budget.baseline_net_income',
  'inequality.top_1_pct_share',
  'inequality.top_10_pct_share',
  'inequality.gini',
  'inequality',
  'poverty.deep_poverty',
  'poverty.poverty.adult',
  'intra_decile.all.No change',
  'intra_decile.all.Gain less than 5%',
  'decile.average',
  'decile.relative',
  'decile',
  'congressional_district_impact',
  'constituency_impact',
  'local_authority_impact',
  'dataset',
  'policyengine_version',
  'policyengine_bundle',
])('given an older result without %s then its overview opens', (path) => {
  const uk = ['constituency_impact', 'local_authority_impact'].includes(path);
  const result = structuredClone(uk ? MOCK_UK_REPORT_OUTPUT_WITH_LA : mockReportOutput);
  const keys = path.split('.');
  const field = keys.pop()!;
  const parent = keys.reduce<Record<string, unknown>>(
    (object, key) => object[key] as Record<string, unknown>,
    result as unknown as Record<string, unknown>
  );
  delete parent[field];

  const report = v2EconomyReport({ result: result as unknown as V2EconomyReportItem['result'] });
  const state = economyReportState(report);

  expect(state.status).toBe('complete');
  expect(state.output).not.toHaveProperty(path.split('.'));
  const metrics = reportMetrics(state.output!, uk ? 'uk' : 'us', {
    stateRevenue: field === 'state_tax_revenue_impact',
  });
  expect(metrics).toHaveLength(3);
  if (field === 'state_tax_revenue_impact' || field === 'budgetary_impact') {
    expect(metrics[0].value).toBe('Unavailable');
  }
});

test.each([null, { ...mockReportOutput, poverty: undefined }])(
  'given no result or a missing overview section then the report explains the failure',
  (result) => {
    const report = v2EconomyReport({ result: result as unknown as V2EconomyReportItem['result'] });
    expect(economyReportState(report)).toMatchObject({
      status: 'error',
      message: 'The report finished without a result.',
    });
  }
);
