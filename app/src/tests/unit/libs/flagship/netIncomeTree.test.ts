import { expect, test } from 'vitest';
import { compareHouseholds } from '@/libs/flagship/householdRun';
import { explainHouseholdChanges } from '@/libs/flagship/netIncomeTree';
import {
  MERTON_PARENT_RESULT,
  MERTON_PARENT_WITHOUT_COUNCIL_TAX_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import type { HouseholdCalculationData } from '@/types/calculation/household';
import type { MetadataState } from '@/types/metadata';

const YEAR = '2026';
const name = 'gov.example.deductions';
const provenance = { policyengineBundle: null };

function explain(
  baseline: HouseholdCalculationData,
  reform: HouseholdCalculationData,
  tax: string
) {
  const metadata = {
    variables: {
      household_net_income: { subtracts: name },
      income_tax: { label: 'Income Tax' },
      national_insurance: { label: 'National Insurance' },
      council_tax: { label: 'Council Tax' },
    },
    parameters: {},
    v2PartParameterValues: { [name]: { '2026-01-01': [tax, 'national_insurance'] } },
  } as unknown as MetadataState;
  const values = [
    { startDate: '2026-01-01', endDate: '2026-12-31', value: ['national_insurance'] },
  ];
  const run = {
    ...compareHouseholds(baseline, reform, YEAR, 'uk'),
    householdId: '1',
    baseline,
    reform,
    provenance: { baseline: provenance, reform: provenance },
  };
  return explainHouseholdChanges(run, 'uk', YEAR, metadata, {
    reform: { parameters: [{ name, values }] },
  });
}

test('excluding an unchanged tax from deductions raises net income', () => {
  const year = (amount: number) => ({ [YEAR]: amount });
  const household = (net: number) => ({
    people: { you: { income_tax: year(3000), national_insurance: year(1000) } },
    benunits: { 'your benefit unit': { members: ['you'], universal_credit: year(0) } },
    households: {
      'your household': {
        members: ['you'],
        household_net_income: year(net),
        household_market_income: year(30000),
        household_benefits: year(0),
        household_tax: year(4000),
        energy_bills_rebate: year(0),
        ebr_council_tax_rebate: year(0),
        ebr_energy_bills_credit: year(0),
      },
    },
  });
  const run = explain(household(26000), household(29000), 'income_tax');

  expect(run.explanations).toEqual(['The reform excludes Income Tax']);
  expect(run.changes).toEqual([
    { id: 'other', label: 'Other', baseline: null, reform: null, effect: 3000 },
  ]);
  expect(run.netIncome.baseline - run.netIncome.reform).toBe(-3000);
});

test('given council tax already left out then only its label changes', () => {
  const baseline = MERTON_PARENT_RESULT;
  const reform = MERTON_PARENT_WITHOUT_COUNCIL_TAX_RESULT;
  const run = explain(baseline, reform, 'council_tax');
  expect(run.explanations).toEqual([]);
  expect(run.changes).toEqual(
    compareHouseholds(baseline, reform, YEAR, 'uk').changes.map((line) =>
      line.id === 'council_tax' ? { ...line, label: 'The reform excludes Council Tax' } : line
    )
  );
});
