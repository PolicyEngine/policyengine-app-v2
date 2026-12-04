import { describe, expect, test } from 'vitest';
import {
  findWeeklyReport,
  reportWeekNumber,
  unscheduledRunSteps,
  valueInForceOn,
  WEEKLY_REPORTS,
  weeklyReformValue,
} from '@/libs/weeklyReports/weeklyReportPlan';
import {
  BEFORE_FIRST_WEEK,
  FIFTIETH_WEEK_SCHEDULED_RUN,
  FIRST_WEEK_LAST_MOMENT,
  FIRST_WEEK_SCHEDULED_RUN,
  FIRST_WEEK_START,
  MONDAY_AFTER_FIRST_SCHEDULED_RUN,
  MOST_UNSCHEDULED_RUN_STEPS,
  ROUND_RATES,
  SECOND_WEEK_START,
  THIRD_WEEK_SCHEDULED_RUN,
  UK_BASIC_RATE,
  UK_BASIC_RATE_VALUE,
  UK_FIRST_WEEK_MOST_EXTRA_STEPS_VALUE,
  UK_FIRST_WEEK_ONE_EXTRA_STEP_VALUE,
  UK_FIRST_WEEK_REFORM_VALUE,
  US_THIRD_WEEK_REFORM_VALUE,
  US_TOP_RATE,
  US_TOP_RATE_VALUE,
} from '@/tests/fixtures/libs/weeklyReports/weeklyReportMocks';

describe('WEEKLY_REPORTS', () => {
  test('given the weekly job then it submits the five reports the run-time page shows', () => {
    // Then
    expect(
      WEEKLY_REPORTS.map(({ id, countryId, region, parameterPath, withLocalAreas }) => ({
        id,
        countryId,
        region,
        parameterPath,
        withLocalAreas,
      }))
    ).toEqual([
      {
        id: 'uk',
        countryId: 'uk',
        region: null,
        parameterPath: UK_BASIC_RATE,
        withLocalAreas: true,
      },
      {
        id: 'us',
        countryId: 'us',
        region: null,
        parameterPath: US_TOP_RATE,
        withLocalAreas: false,
      },
      {
        id: 'california',
        countryId: 'us',
        region: 'state/ca',
        parameterPath: US_TOP_RATE,
        withLocalAreas: false,
      },
      {
        id: 'utah',
        countryId: 'us',
        region: 'state/ut',
        parameterPath: US_TOP_RATE,
        withLocalAreas: false,
      },
      {
        id: 'rhode-island',
        countryId: 'us',
        region: 'state/ri',
        parameterPath: US_TOP_RATE,
        withLocalAreas: false,
      },
    ]);
  });
});

describe('findWeeklyReport', () => {
  test('given a known report name then it answers that report', () => {
    // Then
    expect(findWeeklyReport('utah').region).toBe('state/ut');
  });

  test('given an unknown report name then it throws naming the known ones', () => {
    // Then
    expect(() => findWeeklyReport('texas')).toThrow(
      'Unknown weekly report "texas". Known reports: uk, us, california, utah, rhode-island.'
    );
  });
});

describe('reportWeekNumber', () => {
  test('given the first week from its Wednesday to the next Tuesday then the week number is 1', () => {
    // Then
    expect([
      reportWeekNumber(FIRST_WEEK_START),
      reportWeekNumber(FIRST_WEEK_SCHEDULED_RUN),
      reportWeekNumber(FIRST_WEEK_LAST_MOMENT),
    ]).toEqual([1, 1, 1]);
  });

  test('given a run on the Monday after the scheduled Sunday then the week number is that Sunday week', () => {
    // Then
    expect(reportWeekNumber(MONDAY_AFTER_FIRST_SCHEDULED_RUN)).toBe(
      reportWeekNumber(FIRST_WEEK_SCHEDULED_RUN)
    );
  });

  test('given the next Wednesday then the week number is 2', () => {
    // Then
    expect(reportWeekNumber(SECOND_WEEK_START)).toBe(2);
  });

  test('given a date before the first week then it throws', () => {
    // Then
    expect(() => reportWeekNumber(BEFORE_FIRST_WEEK)).toThrow(
      'The weekly reports start in the week of 2026-12-02'
    );
  });
});

describe('weeklyReformValue', () => {
  test('given a scheduled run in the first week then the value is one step above current law', () => {
    // Then
    expect(weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, null)).toBe(
      UK_FIRST_WEEK_REFORM_VALUE
    );
  });

  test('given a scheduled run in week 50 then its values are not round rates people also run', () => {
    // When
    const values = [
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIFTIETH_WEEK_SCHEDULED_RUN, null),
      weeklyReformValue(US_TOP_RATE_VALUE, FIFTIETH_WEEK_SCHEDULED_RUN, null),
    ];

    // Then
    expect({
      week: reportWeekNumber(FIFTIETH_WEEK_SCHEDULED_RUN),
      roundValues: values.filter((value) => ROUND_RATES.includes(value)),
    }).toEqual({ week: 50, roundValues: [] });
  });

  test('given a scheduled run in the third week then the value is three steps above current law', () => {
    // Then
    expect(weeklyReformValue(US_TOP_RATE_VALUE, THIRD_WEEK_SCHEDULED_RUN, null)).toBe(
      US_THIRD_WEEK_REFORM_VALUE
    );
  });

  test('given extra steps then each adds a hundred-millionth', () => {
    // Then
    expect([
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, 1),
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, MOST_UNSCHEDULED_RUN_STEPS),
    ]).toEqual([UK_FIRST_WEEK_ONE_EXTRA_STEP_VALUE, UK_FIRST_WEEK_MOST_EXTRA_STEPS_VALUE]);
  });

  test('given any unscheduled run then the value never equals a scheduled week value', () => {
    // Given
    const scheduledValues = new Set(
      [1, 2, 3, 4, 5].map((week) =>
        weeklyReformValue(
          UK_BASIC_RATE_VALUE,
          new Date(FIRST_WEEK_START.getTime() + (week - 1) * 7 * 24 * 60 * 60 * 1000),
          null
        )
      )
    );

    // When
    const unscheduledValues = Array.from({ length: 2000 }, (_unused, runIndex) =>
      weeklyReformValue(
        UK_BASIC_RATE_VALUE,
        FIRST_WEEK_SCHEDULED_RUN,
        unscheduledRunSteps({
          eventName: 'workflow_dispatch',
          runNumber: runIndex + 1,
          runAttempt: 1,
        })
      )
    );

    // Then
    expect(unscheduledValues.filter((value) => scheduledValues.has(value))).toEqual([]);
  });
});

describe('unscheduledRunSteps', () => {
  test("given a scheduled run's first attempt then it adds nothing to the week's value", () => {
    // Then
    expect(unscheduledRunSteps({ eventName: 'schedule', runNumber: 12, runAttempt: 1 })).toBeNull();
  });

  test("given a re-run of a scheduled run then its value differs from the scheduled run's", () => {
    // Given
    const rerunSteps = unscheduledRunSteps({ eventName: 'schedule', runNumber: 12, runAttempt: 2 });

    // Then
    expect(weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, rerunSteps)).not.toBe(
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, null)
    );
  });

  test('given different runs and attempts in one week then their values all differ', () => {
    // Given: re-runs of scheduled runs and runs started by hand, close together.
    const runs = [10, 11, 12, 13, 14, 40, 41, 120, 121].flatMap((runNumber) =>
      [1, 2, 3, 4, 9].flatMap((runAttempt) => [
        ...(runAttempt > 1 ? [{ eventName: 'schedule', runNumber, runAttempt }] : []),
        { eventName: 'workflow_dispatch', runNumber: runNumber + 500, runAttempt },
      ])
    );

    // When
    const values = runs.map((run) =>
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, unscheduledRunSteps(run))
    );

    // Then
    expect(new Set(values).size).toBe(runs.length);
  });

  test("given the most extra steps then the value stays below the next week's scheduled value", () => {
    // Given
    const mostSteps = unscheduledRunSteps({
      eventName: 'workflow_dispatch',
      runNumber: 998,
      runAttempt: 9,
    });

    // Then
    expect(
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, mostSteps)
    ).toBeLessThan(weeklyReformValue(UK_BASIC_RATE_VALUE, SECOND_WEEK_START, null));
  });
});

describe('valueInForceOn', () => {
  test('given dated values then it answers the latest one starting on or before the date', () => {
    // Then
    expect(
      valueInForceOn({ '2015-01-01': 0.4, '2020-04-06': 0.37, '2027-01-01': 0.39 }, '2026-01-01')
    ).toBe(0.37);
  });

  test('given no value in force on the date then it throws', () => {
    // Then
    expect(() => valueInForceOn({ '2027-01-01': 0.39 }, '2026-01-01')).toThrow(
      'No numeric value is in force on 2026-01-01'
    );
  });
});
