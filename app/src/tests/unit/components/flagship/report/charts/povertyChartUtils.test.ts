import { describe, expect, test } from 'vitest';
import { povertyChanges } from '@/components/flagship/report/charts/povertyChartUtils';
import { REPORT_4332_OUTPUT } from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';

/** A change as the poverty charts label it: "-0.5%". */
const asLabel = (change: number | null) =>
  change === null ? 'n/a' : `${(change * 100).toFixed(1)}%`;

describe('povertyChanges', () => {
  test("given report 4332 then povertyChanges gives each group's change the poverty charts label, by age, gender and race, regular and deep", () => {
    // When
    const byAge = povertyChanges(REPORT_4332_OUTPUT, 'poverty', 'by-age');
    const deepByAge = povertyChanges(REPORT_4332_OUTPUT, 'deep_poverty', 'by-age');
    const byGender = povertyChanges(REPORT_4332_OUTPUT, 'poverty', 'by-gender');
    const deepByGender = povertyChanges(REPORT_4332_OUTPUT, 'deep_poverty', 'by-gender');
    const byRace = povertyChanges(REPORT_4332_OUTPUT, 'poverty', 'by-race');

    // Then
    expect(byAge.map(({ name, change }) => [name, asLabel(change)])).toEqual([
      ['Children', '-0.5%'],
      ['Adults 18 to 64', '-0.2%'],
      ['Adults 65 and over', '0.0%'],
      ['All', '-0.2%'],
    ]);
    expect(byAge[0]).toEqual({
      name: 'Children',
      baseline: REPORT_4332_OUTPUT.poverty.poverty.child.baseline,
      reform: REPORT_4332_OUTPUT.poverty.poverty.child.reform,
      change:
        REPORT_4332_OUTPUT.poverty.poverty.child.reform /
          REPORT_4332_OUTPUT.poverty.poverty.child.baseline -
        1,
    });
    expect(deepByAge.map(({ change }) => asLabel(change))).toEqual([
      '0.0%',
      '0.0%',
      '0.0%',
      '0.0%',
    ]);
    expect(byGender.map(({ name, change }) => [name, asLabel(change)])).toEqual([
      ['Male', '-0.3%'],
      ['Female', '-0.2%'],
      ['All', '-0.2%'],
    ]);
    expect(deepByGender.map(({ name }) => name)).toEqual(['Male', 'Female', 'All']);
    expect(byRace.map(({ name, change }) => [name, asLabel(change)])).toEqual([
      ['Black', '0.0%'],
      ['Other', '0.0%'],
      ['White', '0.0%'],
      ['Hispanic', '-0.8%'],
      ['All', '-0.2%'],
    ]);
  });
});
