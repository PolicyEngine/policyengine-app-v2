import { describe, expect, test } from 'vitest';
import { reportCoverHeading } from '@/libs/flagship/reportCoverHeading';
import type { RunReportProvision } from '@/libs/flagship/runReport';

const CTC_BASE_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
const STANDARD_DEDUCTION = 'gov.irs.deductions.standard.amount.SINGLE';
const TITLE = 'Bigger CTC';

/** One changed parameter, at `value`, with current law at `baselineValue`. */
const change = (path: string, value: number, baselineValue: number): RunReportProvision => ({
  path,
  breadcrumb: path,
  unit: 'currency-USD',
  value,
  baselineValue,
});

describe('reportCoverHeading', () => {
  test("given a reform that raises only the Child Tax Credit's base amount then the cover says it increases the credit", () => {
    expect(reportCoverHeading([change(CTC_BASE_AMOUNT, 3000, 2200)], undefined, TITLE)).toBe(
      'Increasing the Child Tax Credit'
    );
  });

  test("given a reform that lowers only the Child Tax Credit's base amount then the cover says it reduces the credit", () => {
    expect(reportCoverHeading([change(CTC_BASE_AMOUNT, 1000, 2200)], undefined, TITLE)).toBe(
      'Reducing the Child Tax Credit'
    );
  });

  test("given a reform that sets the Child Tax Credit's base amount to current law then the cover says it sets the credit", () => {
    expect(reportCoverHeading([change(CTC_BASE_AMOUNT, 2200, 2200)], undefined, TITLE)).toBe(
      'Setting the Child Tax Credit'
    );
  });

  test('given the same reform compared with a saved reform then the cover says it changes the credit', () => {
    expect(
      reportCoverHeading([change(CTC_BASE_AMOUNT, 3000, 2200)], 'Last year’s plan', TITLE)
    ).toBe('Changing the Child Tax Credit');
  });

  test("given a reform that changes another parameter, or more than one, then the cover is the report's title", () => {
    expect(reportCoverHeading([change(STANDARD_DEDUCTION, 20000, 15000)], undefined, TITLE)).toBe(
      TITLE
    );
    expect(
      reportCoverHeading(
        [change(CTC_BASE_AMOUNT, 3000, 2200), change(STANDARD_DEDUCTION, 20000, 15000)],
        undefined,
        TITLE
      )
    ).toBe(TITLE);
    expect(reportCoverHeading([], undefined, TITLE)).toBe(TITLE);
  });
});
