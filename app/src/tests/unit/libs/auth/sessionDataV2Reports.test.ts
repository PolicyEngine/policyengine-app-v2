import { beforeEach, describe, expect, test } from 'vitest';
import { clearSignedInSessionData, endSignedInSession } from '@/libs/auth/sessionData';
import { comparisonReports, forgetComparisonReports } from '@/libs/flagship/comparisonReports';

const COMPARISON = {
  countryId: 'us',
  regionCode: 'state/ca',
  baselinePolicyId: null,
  reformPolicyId: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
};
const YEAR_REPORT = {
  reportId: '8b3d4e5f-6a7b-4c8d-ae9f-1a2b3c4d5e6f',
  runId: '5a6b7c8d-9e0f-4a1b-82c3-4d5e6f7a8b9c',
};

/** What a session that scored a bill for a year holds: the economy report it submitted. */
function holdSessionReports() {
  comparisonReports.rememberYear(COMPARISON, 2027, YEAR_REPORT);
}

function sessionReportsHeld() {
  return [comparisonReports.year(COMPARISON, 2027)];
}

describe('session data and the v2 reports a session opened', () => {
  beforeEach(() => {
    forgetComparisonReports();
  });

  test('given sign-out then the reports the session opened are forgotten', () => {
    holdSessionReports();

    clearSignedInSessionData();

    expect(sessionReportsHeld()).toEqual([undefined]);
  });

  test('given a session that ended in this page then the reports it opened are forgotten', () => {
    holdSessionReports();

    endSignedInSession();

    expect(sessionReportsHeld()).toEqual([undefined]);
  });
});
