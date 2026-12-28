import { describe, expect, test } from 'vitest';
import { householdMetrics } from '@/components/flagship/report/household/householdMetrics';

/** The headline numbers of a household whose net income goes from one amount to another. */
const metricsOf = (baseline: number, reform: number, runsReform = true) =>
  householdMetrics({ baseline, reform, change: reform - baseline }, 'us', { runsReform });

describe('householdMetrics', () => {
  test('given a gain then its amount leads, then net income after the reform and the relative change', () => {
    expect(metricsOf(72000, 73000)).toEqual([
      { value: '$1,000', label: 'Annual net income gain' },
      { value: '$73,000', label: 'Annual net income after the reform' },
      { value: '1.4% increase', label: 'Net income · relative change' },
    ]);
  });

  test('given a loss then its label says so, and its amount has no sign', () => {
    expect(metricsOf(72000, 71100)).toEqual([
      { value: '$900', label: 'Annual net income loss' },
      { value: '$71,100', label: 'Annual net income after the reform' },
      { value: '1.3% decrease', label: 'Net income · relative change' },
    ]);
  });

  test('given a change of less than half a dollar then every number reads as no change', () => {
    expect(metricsOf(72000, 72000.4)).toEqual([
      { value: '$0', label: 'Annual net income change' },
      { value: '$72,000', label: 'Annual net income after the reform' },
      { value: 'No change', label: 'Net income · relative change' },
    ]);
  });

  test('given no net income under the baseline then the relative change is unavailable', () => {
    expect(metricsOf(0, 1000)[2]).toEqual({
      value: 'Relative change unavailable',
      label: 'Net income · relative change',
    });
  });

  test('given one policy then its annual net income is the only number', () => {
    expect(metricsOf(72000, 72000, false)).toEqual([
      { value: '$72,000', label: 'Annual net income' },
    ]);
  });
});
