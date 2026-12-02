import { describe, expect, test } from 'vitest';
import {
  findWeeklyReport,
  reportWeekNumber,
  valueInForceOn,
  WEEKLY_REPORTS,
  weeklyReformValue,
} from '@/libs/weeklyReports/weeklyReportPlan';
import {
  BEFORE_FIRST_WEEK,
  FIRST_WEEK_MONDAY,
  FIRST_WEEK_SCHEDULED_RUN,
  SECOND_WEEK_MONDAY,
  THIRD_WEEK_SCHEDULED_RUN,
  UK_BASIC_RATE,
  UK_BASIC_RATE_VALUE,
  UK_FIRST_WEEK_MANUAL_RUN_1_VALUE,
  UK_FIRST_WEEK_MANUAL_RUN_99_VALUE,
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
  test('given the first week from its Monday to its Sunday then the week number is 1', () => {
    // Then
    expect([
      reportWeekNumber(FIRST_WEEK_MONDAY),
      reportWeekNumber(FIRST_WEEK_SCHEDULED_RUN),
    ]).toEqual([1, 1]);
  });

  test('given the next Monday then the week number is 2', () => {
    // Then
    expect(reportWeekNumber(SECOND_WEEK_MONDAY)).toBe(2);
  });

  test('given a date before the first week then it throws', () => {
    // Then
    expect(() => reportWeekNumber(BEFORE_FIRST_WEEK)).toThrow(
      'The weekly reports start in the week of 2026-11-30'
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

  test('given a scheduled run in the third week then the value is three steps above current law', () => {
    // Then
    expect(weeklyReformValue(US_TOP_RATE_VALUE, THIRD_WEEK_SCHEDULED_RUN, null)).toBe(
      US_THIRD_WEEK_REFORM_VALUE
    );
  });

  test('given a manual run then it adds a smaller step from the run number', () => {
    // Then
    expect([
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, 1),
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, 99),
    ]).toEqual([UK_FIRST_WEEK_MANUAL_RUN_1_VALUE, UK_FIRST_WEEK_MANUAL_RUN_99_VALUE]);
  });

  test('given any manual run number then the value never equals a scheduled week value', () => {
    // Given
    const scheduledValues = new Set(
      [1, 2, 3, 4, 5].map((week) =>
        weeklyReformValue(
          UK_BASIC_RATE_VALUE,
          new Date(FIRST_WEEK_MONDAY.getTime() + (week - 1) * 7 * 24 * 60 * 60 * 1000),
          null
        )
      )
    );

    // When
    const manualValues = Array.from({ length: 300 }, (_unused, runIndex) =>
      weeklyReformValue(UK_BASIC_RATE_VALUE, FIRST_WEEK_SCHEDULED_RUN, runIndex + 1)
    );

    // Then
    expect(manualValues.filter((value) => scheduledValues.has(value))).toEqual([]);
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
