import { describe, expect, test } from 'vitest';
import {
  isRunOutOfDate,
  rerunOffer,
  runDetailsParts,
  runKeyTexts,
  runStatusLabel,
  runVersionsText,
  shortDateText,
} from '@/libs/flagship/reportRunVersions';
import {
  budgetWindowRunItem,
  currentReportRunItem,
  currentVersions,
  OLDER_COUNTRY_PACKAGE_VERSION,
  reportRunItem,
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

describe('rerunOffer', () => {
  test('given an out-of-date run then a re-run is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: reportRunItem(),
      currentVersions: currentVersions(),
      isAdmin: false,
    });

    // Then
    expect(offer).toEqual({ kind: 'out_of_date', currentVersions: currentVersions() });
  });

  test('given a run on the current versions and an admin then a forced recalculation is offered', () => {
    // When
    const offer = rerunOffer({
      shownRun: currentReportRunItem(),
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

describe('shortDateText', () => {
  test('given a US report then the date reads month, day and year, the month shortened with a full stop', () => {
    expect(shortDateText('2026-12-16T12:00:00Z', 'us')).toBe('Dec. 16, 2026');
  });

  test('given a UK report then the date reads day, month and year, the month shortened with a full stop', () => {
    expect(shortDateText('2026-12-16T12:00:00Z', 'uk')).toBe('16 Dec. 2026');
  });

  test('given May, whose short form is its whole name, then it has no full stop', () => {
    expect(shortDateText('2026-05-05T12:00:00Z', 'us')).toBe('May 5, 2026');
    expect(shortDateText('2026-05-05T12:00:00Z', 'uk')).toBe('5 May 2026');
  });
});

describe('runDetailsParts', () => {
  test("given a US run then it names the .py version, then the day the run was calculated, and not the country package's version", () => {
    expect(runDetailsParts(reportRunItem({ completed_at: '2026-12-16T12:00:00Z' }), 'us')).toEqual([
      'policyengine.py v. 4.18.11',
      'Calculated Dec. 16, 2026',
    ]);
  });

  test('given a UK run then the day is written the British way', () => {
    expect(runDetailsParts(reportRunItem({ completed_at: '2026-12-16T12:00:00Z' }), 'uk')).toEqual([
      'policyengine.py v. 4.18.11',
      'Calculated 16 Dec. 2026',
    ]);
  });

  test.each([
    ['still calculating', { status: 'running', completed_at: null }],
    ['that failed', { status: 'failed', completed_at: '2026-12-15T12:05:00Z' }],
  ] as const)('given a run that has not succeeded, one %s, then it gives no day', (_state, run) => {
    // Then
    expect(runDetailsParts(reportRunItem(run), 'us')).toEqual(['policyengine.py v. 4.18.11']);
  });

  test('given a run that names no .py version then only the day is given', () => {
    // Given: a budget window's run, which names no versions
    const run = {
      ...reportRunItem({ completed_at: '2026-12-16T12:00:00Z' }),
      policyengine_version: null,
    };

    // Then
    expect(runDetailsParts(run, 'us')).toEqual(['Calculated Dec. 16, 2026']);
  });

  test("given a run whose date can't be read then only the .py version is given", () => {
    // Given
    const run = reportRunItem({ completed_at: 'not a date' });

    // Then
    expect(runDetailsParts(run, 'us')).toEqual(['policyengine.py v. 4.18.11']);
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

test('recorded bundle identifies the data release in run history', () => {
  const policyengine_bundle = { data_package: 'test-data', data_version: '2', bundle_id: 'b3' };
  const run = { ...reportRunItem(), policyengine_bundle };
  expect(runVersionsText(run, 'us')).toContain('test-data 2');
  expect(runVersionsText(run, 'us')).toContain('b3');
});

describe('runKeyTexts', () => {
  test('given two runs on one version that completed in the same minute then their keys differ', () => {
    // Given
    const version = currentVersions();
    const runAt = (completedAt: string) => ({
      created_at: completedAt,
      completed_at: completedAt,
      policyengine_version: version.policyengine_version,
    });
    const runs = [
      runAt('2026-12-28T15:04:10Z'),
      runAt('2026-12-28T15:04:50Z'),
      runAt('2026-12-28T15:04:50Z'),
    ];

    // When
    const keys = runKeyTexts(runs, 'us');

    // Then
    expect(new Set(keys).size).toBe(runs.length);
  });
});
