import { beforeEach, describe, expect, test } from 'vitest';
import { clearSignedInSessionData, endSignedInSession } from '@/libs/auth/sessionData';
import {
  forgetSignedInRequestedYears,
  signedInRequestedYears,
} from '@/libs/flagship/signedInRequestedYears';

/** A v1 report's numbered link, which the report page opens until the report is migrated. */
const NUMBERED_LINK = '615';

describe('session data and the budget-window years a signed-in session asked for', () => {
  beforeEach(() => {
    forgetSignedInRequestedYears();
  });

  test('given sign-out then the years asked for on a report link are forgotten', () => {
    signedInRequestedYears.set(NUMBERED_LINK, ['2027']);

    clearSignedInSessionData();

    expect(signedInRequestedYears.get(NUMBERED_LINK)).toBeUndefined();
  });

  test('given a session that ended in this page then the years asked for are forgotten', () => {
    signedInRequestedYears.set(NUMBERED_LINK, ['2027']);

    endSignedInSession();

    expect(signedInRequestedYears.get(NUMBERED_LINK)).toBeUndefined();
  });
});
