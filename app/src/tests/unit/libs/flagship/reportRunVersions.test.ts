import { describe, expect, test } from 'vitest';
import {
  isRunOutOfDate,
  newerRunOnCurrentVersions,
  rerunOffer,
  runStatusLabel,
  runVersionsText,
} from '@/libs/flagship/reportRunVersions';
import {
  budgetWindowRunItem,
  CURRENT_COUNTRY_PACKAGE_VERSION,
  CURRENT_POLICYENGINE_VERSION,
  CURRENT_RUN_ID,
  CURRENT_WINDOW_RUN_ID,
  currentReportRunItem,
  currentVersions,
  FAILED_RUN_ID,
  OLDER_COUNTRY_PACKAGE_VERSION,
  reportRunItem,
  SHOWN_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';

describe('isRunOutOfDate', () => {
  test('given a run on the current versions then it is not out of date', () => {
    expect(isRunOutOfDate(currentReportRunItem(), currentVersions())).toBe(false);
  });

  test('given a run on an older PolicyEngine.py version then it is out of date', () => {
    expect(isRunOutOfDate(reportRunItem(), currentVersions())).toBe(true);
  });

  test('given a run on another country package version alone then it is out of date', () => {
    // Given
    const run = currentReportRunItem({ country_package_version: OLDER_COUNTRY_PACKAGE_VERSION });

    // Then
    expect(isRunOutOfDate(run, currentVersions())).toBe(true);
  });

  test('given a budget-window run that names no versions then nothing says it is out of date', () => {
    // Given
    const run = budgetWindowRunItem({ country_package_version: null, policyengine_version: null });

    // Then
    expect(isRunOutOfDate(run, currentVersions())).toBe(false);
  });

  test('given no run then nothing is out of date', () => {
    expect(isRunOutOfDate(null, currentVersions())).toBe(false);
  });
});

describe('newerRunOnCurrentVersions', () => {
  test('given a succeeded run on the current versions beside the shown one then it is offered', () => {
    // Given
    const runs = [currentReportRunItem(), reportRunItem()];

    // When
    const newer = newerRunOnCurrentVersions(runs, SHOWN_RUN_ID, currentVersions());

    // Then
    expect(newer?.id).toBe(CURRENT_RUN_ID);
  });

  test('given a run on the current versions still calculating then it is offered too', () => {
    // Given
    const runs = [currentReportRunItem({ status: 'running' }), reportRunItem()];

    // Then
    expect(newerRunOnCurrentVersions(runs, SHOWN_RUN_ID, currentVersions())?.id).toBe(
      CURRENT_RUN_ID
    );
  });

  test('given only a failed run on the current versions then none is offered', () => {
    // Given
    const runs = [currentReportRunItem({ id: FAILED_RUN_ID, status: 'failed' }), reportRunItem()];

    // Then
    expect(newerRunOnCurrentVersions(runs, SHOWN_RUN_ID, currentVersions())).toBeUndefined();
  });

  test('given the shown run is itself on the current versions then none is offered', () => {
    // Given
    const runs = [currentReportRunItem()];

    // Then
    expect(newerRunOnCurrentVersions(runs, CURRENT_RUN_ID, currentVersions())).toBeUndefined();
  });

  test('given a forced budget-window run on the current versions then it is not offered', () => {
    // Given
    const forced = budgetWindowRunItem({
      id: CURRENT_WINDOW_RUN_ID,
      recalculate: true,
      country_package_version: CURRENT_COUNTRY_PACKAGE_VERSION,
      policyengine_version: CURRENT_POLICYENGINE_VERSION,
    });

    // Then
    expect(newerRunOnCurrentVersions([forced], SHOWN_RUN_ID, currentVersions())).toBeUndefined();
  });
});

describe('rerunOffer', () => {
  test('given an out-of-date run and a newer run on the current versions then the newer result is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: reportRunItem(),
      runs: [currentReportRunItem(), reportRunItem()],
      currentVersions: currentVersions(),
      isAdmin: false,
    });

    // Then
    expect(offer).toEqual({
      kind: 'newer_result',
      currentVersions: currentVersions(),
      newerRun: currentReportRunItem(),
    });
  });

  test('given an out-of-date run and no newer run then a re-run is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: reportRunItem(),
      runs: [reportRunItem()],
      currentVersions: currentVersions(),
      isAdmin: false,
    });

    // Then
    expect(offer).toEqual({ kind: 'out_of_date', currentVersions: currentVersions() });
  });

  test('given an out-of-date run before its runs are listed then a re-run is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: reportRunItem(),
      runs: undefined,
      currentVersions: currentVersions(),
      isAdmin: false,
    });

    // Then
    expect(offer.kind).toBe('out_of_date');
  });

  test('given a run on the current versions and an admin then a forced recalculation is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: currentReportRunItem(),
      runs: [currentReportRunItem()],
      currentVersions: currentVersions(),
      isAdmin: true,
    });

    // Then
    expect(offer).toEqual({ kind: 'recalculate' });
  });

  test('given a run on the current versions and anyone else then nothing is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: currentReportRunItem(),
      runs: [currentReportRunItem()],
      currentVersions: currentVersions(),
      isAdmin: false,
    });

    // Then
    expect(offer).toEqual({ kind: 'none' });
  });

  test('given the shown run still calculating then nothing is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: reportRunItem({ status: 'running' }),
      runs: [currentReportRunItem()],
      currentVersions: currentVersions(),
      isAdmin: true,
    });

    // Then
    expect(offer).toEqual({ kind: 'none' });
  });

  test('given no shown run then nothing is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: null,
      runs: [],
      currentVersions: currentVersions(),
      isAdmin: true,
    });

    // Then
    expect(offer).toEqual({ kind: 'none' });
  });
});

describe('runVersionsText', () => {
  test('given a US run then it names PolicyEngine.py and the US country package', () => {
    expect(runVersionsText(reportRunItem(), 'us')).toBe(
      'PolicyEngine.py 4.18.11, policyengine-us 1.400.2'
    );
  });

  test('given a UK run then it names the UK country package', () => {
    expect(runVersionsText(currentVersions(), 'uk')).toBe(
      'PolicyEngine.py 4.20.0, policyengine-uk 1.410.0'
    );
  });

  test('given a run that names no versions then there is no text', () => {
    // Given
    const run = budgetWindowRunItem({ country_package_version: null, policyengine_version: null });

    // Then
    expect(runVersionsText(run, 'us')).toBeNull();
  });
});

describe('runStatusLabel', () => {
  test('given each status then it is said in sentence case', () => {
    expect(runStatusLabel('pending')).toBe('Queued');
    expect(runStatusLabel('running')).toBe('Calculating');
    expect(runStatusLabel('succeeded')).toBe('Complete');
    expect(runStatusLabel('failed')).toBe('Failed');
  });
});
