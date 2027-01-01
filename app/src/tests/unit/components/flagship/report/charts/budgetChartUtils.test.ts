import { describe, expect, test } from 'vitest';
import { budgetCategories } from '@/components/flagship/report/charts/budgetChartUtils';
import { REPORT_4332_OUTPUT } from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';

const { budget } = REPORT_4332_OUTPUT;
const FEDERAL = budget.tax_revenue_impact - budget.state_tax_revenue_impact;

describe('budgetCategories', () => {
  test('given report 4332 then budgetCategories gives the bars BudgetaryImpactSubPage labels', () => {
    // When
    const wide = budgetCategories(REPORT_4332_OUTPUT, 'us');
    const narrow = budgetCategories(REPORT_4332_OUTPUT, 'us', { mobile: true });

    // Then: no bar for the unchanged benefit spending, and the net impact last
    expect(wide).toEqual([
      { name: 'Federal tax revenues', value: FEDERAL, isTotal: false },
      {
        name: 'State and local income tax revenues',
        value: budget.state_tax_revenue_impact,
        isTotal: false,
      },
      { name: 'Net impact', value: budget.budgetary_impact, isTotal: true },
    ]);
    expect(narrow.map((category) => category.name)).toEqual([
      'Federal taxes',
      'State and local income taxes',
      'Net',
    ]);
    expect(budgetCategories(REPORT_4332_OUTPUT, 'uk')[0].name).toBe('Tax revenues');
  });
});
