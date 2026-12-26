import { beforeEach, describe, expect, test } from 'vitest';
import {
  forgetReportPageSessions,
  sessionAutomaticReruns,
} from '@/libs/flagship/reportPageSession';

/** Two saved reports (`/v2/user-reports` rows) of the same API v2 report. */
const SAVED_REPORT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_SAVED_REPORT_ID = '22222222-2222-4222-8222-222222222222';

describe('sessionAutomaticReruns', () => {
  beforeEach(() => {
    forgetReportPageSessions();
  });

  test('given an automatic re-run sent for one saved report then only that saved report counts as sent', () => {
    // When
    sessionAutomaticReruns.markSent(SAVED_REPORT_ID);

    // Then
    expect(sessionAutomaticReruns.sent(SAVED_REPORT_ID)).toBe(true);
    expect(sessionAutomaticReruns.sent(OTHER_SAVED_REPORT_ID)).toBe(false);
  });

  test('given the session forgotten, as on sign-out, then the saved report may be re-run by itself again', () => {
    // Given
    sessionAutomaticReruns.markSent(SAVED_REPORT_ID);
    expect(sessionAutomaticReruns.sent(SAVED_REPORT_ID)).toBe(true);

    // When
    forgetReportPageSessions();

    // Then
    expect(sessionAutomaticReruns.sent(SAVED_REPORT_ID)).toBe(false);
  });

  test("given the session forgotten and a newer request sent then the earlier request's answer leaves the newer one unanswered", () => {
    // Given
    const earlierRequest = sessionAutomaticReruns.markSent(SAVED_REPORT_ID);
    forgetReportPageSessions();
    const newerRequest = sessionAutomaticReruns.markSent(SAVED_REPORT_ID);

    // When
    sessionAutomaticReruns.markAnswered(SAVED_REPORT_ID, earlierRequest);

    // Then
    expect(sessionAutomaticReruns.awaitingAnswer(SAVED_REPORT_ID)).toBe(true);

    // When
    sessionAutomaticReruns.markAnswered(SAVED_REPORT_ID, newerRequest);

    // Then
    expect(sessionAutomaticReruns.awaitingAnswer(SAVED_REPORT_ID)).toBe(false);
  });
});
