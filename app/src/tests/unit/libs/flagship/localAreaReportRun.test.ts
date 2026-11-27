import { describe, expect, test } from 'vitest';
import { localAreaRunToShow } from '@/libs/flagship/localAreaReportRun';
import {
  FAILED_RUN_ID,
  LOCAL_AREA_REPORT_ID,
  localAreaReportRuns,
  localAreaRun,
  NATIONAL_RUN_VERSIONS,
  NEWER_LOCAL_AREA_REPORT_ID,
  NEWER_REPORT_RUN_ID,
  OLDER_RUN_ID,
  OLDER_VERSIONS,
  OTHER_COUNTRY_PACKAGE_VERSIONS,
  RUNNING_RUN_ID,
  SUCCEEDED_RUN_ID,
} from '@/tests/fixtures/libs/flagship/localAreaReportRunMocks';

describe('localAreaRunToShow', () => {
  test('given a succeeded run on the national run’s versions then that run is shown', () => {
    // Given
    const reports = [
      localAreaReportRuns(LOCAL_AREA_REPORT_ID, [localAreaRun(SUCCEEDED_RUN_ID, 'succeeded')]),
    ];

    // When
    const shown = localAreaRunToShow(reports, NATIONAL_RUN_VERSIONS);

    // Then
    expect(shown).toEqual({
      reportId: LOCAL_AREA_REPORT_ID,
      run: localAreaRun(SUCCEEDED_RUN_ID, 'succeeded'),
    });
  });

  test('given runs on other versions only then no run is shown', () => {
    // Given
    const reports = [
      localAreaReportRuns(LOCAL_AREA_REPORT_ID, [
        localAreaRun(OLDER_RUN_ID, 'succeeded', OLDER_VERSIONS),
      ]),
    ];

    // When
    const shown = localAreaRunToShow(reports, NATIONAL_RUN_VERSIONS);

    // Then
    expect(shown).toBeNull();
  });

  test('given the national run’s .py version with another country package version then no run is shown', () => {
    // Given
    const reports = [
      localAreaReportRuns(LOCAL_AREA_REPORT_ID, [
        localAreaRun(OLDER_RUN_ID, 'succeeded', OTHER_COUNTRY_PACKAGE_VERSIONS),
      ]),
    ];

    // When
    const shown = localAreaRunToShow(reports, NATIONAL_RUN_VERSIONS);

    // Then
    expect(shown).toBeNull();
  });

  test('given a newer failed run and an older succeeded run on the versions then the succeeded run is shown', () => {
    // Given
    const reports = [
      localAreaReportRuns(LOCAL_AREA_REPORT_ID, [
        localAreaRun(FAILED_RUN_ID, 'failed'),
        localAreaRun(SUCCEEDED_RUN_ID, 'succeeded'),
      ]),
    ];

    // When
    const shown = localAreaRunToShow(reports, NATIONAL_RUN_VERSIONS);

    // Then
    expect(shown?.run.id).toBe(SUCCEEDED_RUN_ID);
  });

  test('given a running run and a newer failed run on the versions then the running run is shown', () => {
    // Given
    const reports = [
      localAreaReportRuns(LOCAL_AREA_REPORT_ID, [
        localAreaRun(FAILED_RUN_ID, 'failed'),
        localAreaRun(RUNNING_RUN_ID, 'running'),
      ]),
    ];

    // When
    const shown = localAreaRunToShow(reports, NATIONAL_RUN_VERSIONS);

    // Then
    expect(shown?.run.id).toBe(RUNNING_RUN_ID);
  });

  test('given only failed runs on the versions then the newest failed run is shown', () => {
    // Given
    const newerFailedRunId = RUNNING_RUN_ID;
    const reports = [
      localAreaReportRuns(LOCAL_AREA_REPORT_ID, [
        localAreaRun(newerFailedRunId, 'failed'),
        localAreaRun(FAILED_RUN_ID, 'failed'),
      ]),
    ];

    // When
    const shown = localAreaRunToShow(reports, NATIONAL_RUN_VERSIONS);

    // Then
    expect(shown?.run.id).toBe(newerFailedRunId);
  });

  test('given two reports with succeeded runs on the versions then the newest created report’s run is shown', () => {
    // Given: reports come newest created first, as the search answers them.
    const reports = [
      localAreaReportRuns(NEWER_LOCAL_AREA_REPORT_ID, [
        localAreaRun(NEWER_REPORT_RUN_ID, 'succeeded'),
      ]),
      localAreaReportRuns(LOCAL_AREA_REPORT_ID, [localAreaRun(SUCCEEDED_RUN_ID, 'succeeded')]),
    ];

    // When
    const shown = localAreaRunToShow(reports, NATIONAL_RUN_VERSIONS);

    // Then
    expect(shown).toEqual({
      reportId: NEWER_LOCAL_AREA_REPORT_ID,
      run: localAreaRun(NEWER_REPORT_RUN_ID, 'succeeded'),
    });
  });

  test('given a newer report whose run failed and an older one whose run succeeded then the succeeded run is shown', () => {
    // Given
    const reports = [
      localAreaReportRuns(NEWER_LOCAL_AREA_REPORT_ID, [localAreaRun(FAILED_RUN_ID, 'failed')]),
      localAreaReportRuns(LOCAL_AREA_REPORT_ID, [localAreaRun(SUCCEEDED_RUN_ID, 'succeeded')]),
    ];

    // When
    const shown = localAreaRunToShow(reports, NATIONAL_RUN_VERSIONS);

    // Then
    expect(shown?.reportId).toBe(LOCAL_AREA_REPORT_ID);
  });
});
