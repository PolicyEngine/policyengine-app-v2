import { describe, expect, test } from 'vitest';
import {
  householdRunMovesShown,
  withHouseholdRunMoves,
  type HeldHouseholdRuns,
} from '@/libs/flagship/reportHouseholdRunMoves';

const HOUSEHOLD_REPORT_ID = 'household-report';
const OTHER_HOUSEHOLD_REPORT_ID = 'other-household-report';
const FIRST_HOUSEHOLD_RUN = 'household-run-1';
const SECOND_HOUSEHOLD_RUN = 'household-run-2';
const THIRD_HOUSEHOLD_RUN = 'household-run-3';
const CURRENT_REPORT_RUN = 'report-run-1';
const NEW_REPORT_RUN = 'report-run-2';
const LATER_REPORT_RUN = 'report-run-3';

/** A re-run that made the economy report's new run and the household's second run. */
const HELD: HeldHouseholdRuns = {
  reportRunId: NEW_REPORT_RUN,
  households: [{ reportId: HOUSEHOLD_REPORT_ID, runId: FIRST_HOUSEHOLD_RUN }],
  runs: { [HOUSEHOLD_REPORT_ID]: SECOND_HOUSEHOLD_RUN },
};

describe('withHouseholdRunMoves', () => {
  test('given a household moved to a new run then the move replaces the run its link showed', () => {
    // When
    const moves = withHouseholdRunMoves(
      undefined,
      [{ reportId: HOUSEHOLD_REPORT_ID, runId: FIRST_HOUSEHOLD_RUN }],
      { [HOUSEHOLD_REPORT_ID]: SECOND_HOUSEHOLD_RUN }
    );

    // Then
    expect(moves).toEqual({
      [HOUSEHOLD_REPORT_ID]: { from: [FIRST_HOUSEHOLD_RUN], to: SECOND_HOUSEHOLD_RUN },
    });
  });

  test('given an earlier move then a later one replaces every run the earlier one replaced or moved to', () => {
    // Given
    const earlier = {
      [HOUSEHOLD_REPORT_ID]: { from: [FIRST_HOUSEHOLD_RUN], to: SECOND_HOUSEHOLD_RUN },
    };

    // When
    const moves = withHouseholdRunMoves(
      earlier,
      [{ reportId: HOUSEHOLD_REPORT_ID, runId: SECOND_HOUSEHOLD_RUN }],
      { [HOUSEHOLD_REPORT_ID]: THIRD_HOUSEHOLD_RUN }
    );

    // Then
    expect(moves).toEqual({
      [HOUSEHOLD_REPORT_ID]: {
        from: [FIRST_HOUSEHOLD_RUN, SECOND_HOUSEHOLD_RUN],
        to: THIRD_HOUSEHOLD_RUN,
      },
    });
  });

  test('given a household with no new run, or already at it, then it does not move', () => {
    // When
    const moves = withHouseholdRunMoves(
      undefined,
      [
        { reportId: HOUSEHOLD_REPORT_ID, runId: SECOND_HOUSEHOLD_RUN },
        { reportId: OTHER_HOUSEHOLD_REPORT_ID, runId: FIRST_HOUSEHOLD_RUN },
      ],
      { [HOUSEHOLD_REPORT_ID]: SECOND_HOUSEHOLD_RUN }
    );

    // Then
    expect(moves).toEqual({});
  });
});

describe('householdRunMovesShown', () => {
  test('given nothing held then the tab reads the saved moves', () => {
    // Given
    const saved = {
      [HOUSEHOLD_REPORT_ID]: { from: [FIRST_HOUSEHOLD_RUN], to: SECOND_HOUSEHOLD_RUN },
    };

    // When
    const moves = householdRunMovesShown(saved, [], NEW_REPORT_RUN);

    // Then
    expect(moves).toBe(saved);
  });

  test('given held household runs then the tab reads them while the page shows the economy run from the same re-run', () => {
    // When
    const moves = householdRunMovesShown(undefined, [HELD], NEW_REPORT_RUN);

    // Then
    expect(moves).toEqual({
      [HOUSEHOLD_REPORT_ID]: { from: [FIRST_HOUSEHOLD_RUN], to: SECOND_HOUSEHOLD_RUN },
    });
  });

  test('given held household runs then on another economy run the tab moves a household showing a held run back to its saved run', () => {
    // Given
    const saved = {
      [OTHER_HOUSEHOLD_REPORT_ID]: { from: [FIRST_HOUSEHOLD_RUN], to: SECOND_HOUSEHOLD_RUN },
    };

    // When
    const moves = householdRunMovesShown(saved, [HELD], CURRENT_REPORT_RUN);

    // Then
    expect(moves).toEqual({
      ...saved,
      [HOUSEHOLD_REPORT_ID]: { from: [SECOND_HOUSEHOLD_RUN], to: FIRST_HOUSEHOLD_RUN },
    });
  });

  test('given held household runs whose save failed then the tab reads the saved run even at the economy run from the same re-run', () => {
    // When
    const moves = householdRunMovesShown(
      undefined,
      [{ ...HELD, saveFailed: true }],
      NEW_REPORT_RUN
    );

    // Then
    expect(moves).toEqual({
      [HOUSEHOLD_REPORT_ID]: { from: [SECOND_HOUSEHOLD_RUN], to: FIRST_HOUSEHOLD_RUN },
    });
  });

  test('given two re-runs held then the tab moves a household from either one’s run to the run of the economy run shown', () => {
    // Given: a later re-run made another economy run and the household's third run
    const later: HeldHouseholdRuns = {
      reportRunId: LATER_REPORT_RUN,
      households: [{ reportId: HOUSEHOLD_REPORT_ID, runId: FIRST_HOUSEHOLD_RUN }],
      runs: { [HOUSEHOLD_REPORT_ID]: THIRD_HOUSEHOLD_RUN },
    };

    // When
    const moves = householdRunMovesShown(undefined, [HELD, later], LATER_REPORT_RUN);

    // Then
    expect(moves).toEqual({
      [HOUSEHOLD_REPORT_ID]: {
        from: [FIRST_HOUSEHOLD_RUN, SECOND_HOUSEHOLD_RUN],
        to: THIRD_HOUSEHOLD_RUN,
      },
    });
  });
});
