import { describe, expect, test } from 'vitest';
import { householdAmountInputs } from '@/libs/flagship/householdReport';
import { HOUSEHOLD_WITH_TIPS } from '@/tests/fixtures/libs/flagship/householdReportMocks';

describe('householdAmountInputs', () => {
  test('given a household with tip income then its amounts are listed, but not the earnings the chart varies, age, or amounts left at zero', () => {
    expect(householdAmountInputs(HOUSEHOLD_WITH_TIPS)).toEqual(['tip_income']);
  });

  test('Round 68 P1 #3: numeric geography identifiers like state_fips=36 are excluded from earnings chart inputs', () => {
    const withStateFips = HOUSEHOLD_WITH_TIPS.setGroupVariableAtYear(
      'households',
      'your household',
      'state_fips',
      '2026',
      36
    );
    expect(householdAmountInputs(withStateFips)).toEqual(['tip_income']);
  });
});
