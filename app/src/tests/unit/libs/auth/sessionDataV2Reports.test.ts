import { beforeEach, describe, expect, test } from 'vitest';
import { clearSignedInSessionData, endSignedInSession } from '@/libs/auth/sessionData';
import {
  comparisonReports,
  forgetComparisonReports,
  sessionYearReports,
} from '@/libs/flagship/comparisonReports';

const COMPARISON = {
  countryId: 'us',
  regionCode: 'state/ca',
  baselinePolicyId: null,
  reformPolicyId: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
};
const REPORT_ID = '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const YEAR_REPORT_ID = '8b3d4e5f-6a7b-4c8d-ae9f-1a2b3c4d5e6f';

/** What a session that opened a v2 report with its budget window and another year holds. */
function holdSessionReports() {
  comparisonReports.rememberBudgetWindow(COMPARISON, { startYear: 2026, windowSize: 3 }, REPORT_ID);
  comparisonReports.rememberYear(COMPARISON, 2027, YEAR_REPORT_ID);
  sessionYearReports.set(REPORT_ID, { '2027': YEAR_REPORT_ID });
}

function sessionReportsHeld() {
  return [
    comparisonReports.budgetWindow(COMPARISON, { startYear: 2026, windowSize: 3 }),
    comparisonReports.year(COMPARISON, 2027),
    sessionYearReports.get(REPORT_ID),
  ];
}

describe('session data and the v2 reports a session opened', () => {
  beforeEach(() => {
    forgetComparisonReports();
  });

  test('given sign-out then the reports the session opened are forgotten', () => {
    holdSessionReports();

    clearSignedInSessionData();

    expect(sessionReportsHeld()).toEqual([undefined, undefined, undefined]);
  });

  test('given a session that ended in this page then the reports it opened are forgotten', () => {
    holdSessionReports();

    endSignedInSession();

    expect(sessionReportsHeld()).toEqual([undefined, undefined, undefined]);
  });
});
