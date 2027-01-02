import { describe, expect, test } from 'vitest';
import {
  DISTRICT_GAP,
  districtCaution,
  EXPLORE_METRICS,
  exploreMetric,
  formatCount,
  unitPlural,
} from '@/libs/flagship/explore/exploreMetrics';

describe('formatCount', () => {
  test('given millions then it shows one or two decimals', () => {
    expect(formatCount(18_400_000)).toBe('18.4M');
    expect(formatCount(6_704_328)).toBe('6.70M');
  });

  test('given thousands then it shows whole thousands', () => {
    expect(formatCount(849_438)).toBe('849k');
  });

  test('given fewer than a thousand then it shows the number', () => {
    expect(formatCount(412)).toBe('412');
  });
});

describe('benefit measures', () => {
  test('given SNAP then it counts households and says so', () => {
    const snap = exploreMetric('receipt_snap');

    expect(snap.recipients).toEqual({ key: 'recipients_snap', unit: 'household' });
    expect(snap.valueLabel).toBe('of households receive SNAP');
  });

  test('given the EITC then it counts tax units that claim it', () => {
    const eitc = exploreMetric('receipt_eitc');

    expect(eitc.recipients?.unit).toBe('tax unit');
    expect(eitc.valueLabel).toBe('of tax units claim the EITC');
  });

  test('given school meals then it counts school-age children', () => {
    const meals = exploreMetric('receipt_school_meals');

    expect(meals.valueLabel).toBe(
      'of school-age children receive free or reduced-price school meals'
    );
  });

  test('given Medicaid then it counts people', () => {
    expect(unitPlural(exploreMetric('receipt_medicaid').recipients!.unit)).toBe('people');
  });

  test('given every benefit measure then each has a recipients figure', () => {
    const benefits = EXPLORE_METRICS.filter((metric) => metric.theme === 'benefits');

    expect(benefits.every((metric) => metric.recipients?.key.startsWith('recipients_'))).toBe(true);
  });
});

describe('known gaps', () => {
  test('given every measure then none is hidden at any level', () => {
    for (const metric of EXPLORE_METRICS) {
      expect(metric).not.toHaveProperty('hiddenAt');
    }
    expect(EXPLORE_METRICS.map((metric) => metric.key)).toEqual(
      expect.arrayContaining([
        'senior_poverty',
        'top_1_share',
        'receipt_tanf',
        'receipt_wic',
        'receipt_ssi',
        'receipt_aca_ptc',
      ])
    );
  });

  test('given a measure with a known gap then the gap links the issue that tracks it', () => {
    const links = (key: string) =>
      (exploreMetric(key).gaps ?? []).flatMap((gap) => gap.links.map((link) => link.href));

    expect(links('receipt_aca_ptc')).toEqual([
      'https://github.com/PolicyEngine/microcosm/issues/168',
      'https://github.com/PolicyEngine/microcosm/issues/232',
    ]);
    expect(links('poverty')).toContain('https://github.com/PolicyEngine/microcosm/issues/1816');
    expect(links('child_poverty')).toContain(
      'https://github.com/PolicyEngine/microcosm/issues/646'
    );
    expect(links('senior_poverty')).toContain(
      'https://github.com/PolicyEngine/microcosm/issues/1214'
    );
    expect(links('top_1_share')).toContain('https://github.com/PolicyEngine/microcosm/issues/958');
    expect(links('receipt_ssi')).toContain('https://github.com/PolicyEngine/microcosm/pull/509');
    expect(links('receipt_tanf')).toContain('https://github.com/PolicyEngine/microcosm/issues/643');
    expect(links('receipt_wic')).toContain('https://github.com/PolicyEngine/microcosm/pull/1156');
    expect(links('receipt_social_security')).toContain(
      'https://github.com/PolicyEngine/microcosm/issues/1214'
    );
    expect(links('receipt_school_meals')).toContain(
      'https://github.com/PolicyEngine/policyengine-us/issues/278'
    );
    expect(links('state_income_tax_rate')).toContain(
      'https://github.com/PolicyEngine/policyengine-us/pull/9694'
    );
    expect(DISTRICT_GAP.links[0].href).toBe(
      'https://github.com/PolicyEngine/microcosm/issues/1673'
    );
  });
});

describe('districtCaution', () => {
  test('given a Gini index above 1 then the caution says the value is not possible', () => {
    expect(districtCaution(exploreMetric('gini'), 1.2)).toMatch(/not possible/);
  });

  test('given a value in range then the caution names the small sample', () => {
    expect(districtCaution(exploreMetric('poverty'), 0.1)).toMatch(/small sample/);
    expect(districtCaution(exploreMetric('gini'), 0.45)).toMatch(/very high incomes/);
  });
});
