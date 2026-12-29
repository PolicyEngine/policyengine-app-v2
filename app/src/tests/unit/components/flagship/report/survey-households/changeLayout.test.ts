import { describe, expect, test } from 'vitest';
import {
  layoutChanges,
  percentAxis,
  percentPosition,
  type ChangeLayoutInput,
} from '@/components/flagship/report/survey-households/changeLayout';
import {
  householdChanges,
  householdSizes,
} from '@/components/flagship/report/survey-households/householdValues';
import {
  circlesInside,
  deepestOverlap,
} from '@/tests/fixtures/components/flagship/report/survey-households/householdChartMocks';
import {
  fewSurveyHouseholds,
  nationalSurveyHouseholds,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

const NATIONAL = nationalSurveyHouseholds();
const NATIONAL_CHANGES = householdChanges(NATIONAL);
const NATIONAL_INPUT = {
  ...NATIONAL_CHANGES,
  axis: percentAxis(NATIONAL_CHANGES),
  sizes: householdSizes(NATIONAL, 'households'),
};
const DRAWN_COUNT = NATIONAL_CHANGES.columns.filter((column) => column >= 0).length;
const UNCHANGED_COUNT = NATIONAL_CHANGES.columns.filter(
  (column, household) => column >= 0 && NATIONAL_CHANGES.percents[household] === 0
).length;

/** The chart beside its axis on a phone 375 px wide, and in a wide window. */
const CHART_SIZES = [
  { width: 297, height: 360 },
  { width: 1144, height: 720 },
];

/** How far a circle's centre may be from its percentage's place, in pixels, so that it fills a gap beside it. */
const GREATEST_SIDE_STEP = 1.5;

/** Changes of a few households, all of one size, in a chart 1,000 px wide: a column is 100 px. */
function fewChanges(changes: { percent: number; column: number }[]): ChangeLayoutInput {
  const percents = Float64Array.from(changes, ({ percent }) => percent);
  const columns = Int8Array.from(changes, ({ column }) => column);
  return {
    percents,
    columns,
    axis: percentAxis({ percents, columns }),
    sizes: changes.map(() => 1),
    width: 1_000,
    height: 500,
  };
}

describe('layoutChanges', { timeout: 30_000 }, () => {
  test.each(CHART_SIZES)(
    'given the national dataset then a chart $width px wide has a circle inside it for each household with a decile, and none overlap',
    ({ width, height }) => {
      // When
      const circles = layoutChanges({ ...NATIONAL_INPUT, width, height });

      // Then
      expect(UNCHANGED_COUNT).toBeGreaterThan(1_000);
      expect(DRAWN_COUNT - UNCHANGED_COUNT).toBeGreaterThan(1_000);
      expect(circles.radius.filter((radius) => radius > 0)).toHaveLength(DRAWN_COUNT);
      expect(circlesInside(circles, width, height)).toBe(DRAWN_COUNT);
      expect(deepestOverlap(circles, width, height)).toBeLessThan(0.001);
    }
  );

  test.each(CHART_SIZES)(
    'given the national dataset then in a chart $width px wide each circle is in its decile’s column, at its percentage or in the band at 0%',
    ({ width, height }) => {
      // Given
      const { percents, columns, axis } = NATIONAL_INPUT;

      // When
      const { x, y, radius, bandHeight } = layoutChanges({ ...NATIONAL_INPUT, width, height });

      // Then
      const middleOfBand = percentPosition(0, axis, { height, bandHeight });
      let farthestFromColumn = 0;
      let farthestFromPercent = 0;
      let farthestInBand = 0;
      columns.forEach((column, household) => {
        if (column >= 0) {
          const centre = ((column + 0.5) * width) / 10;
          farthestFromColumn = Math.max(
            farthestFromColumn,
            Math.abs(x[household] - centre) + radius[household]
          );
          if (percents[household] === 0) {
            farthestInBand = Math.max(
              farthestInBand,
              Math.abs(y[household] - middleOfBand) + radius[household]
            );
          } else {
            farthestFromPercent = Math.max(
              farthestFromPercent,
              Math.abs(
                y[household] - percentPosition(percents[household], axis, { height, bandHeight })
              )
            );
          }
        }
      });
      expect(farthestFromColumn).toBeLessThanOrEqual(width / 10 / 2);
      expect(farthestFromPercent).toBeLessThanOrEqual(GREATEST_SIDE_STEP + 0.001);
      expect(farthestInBand).toBeGreaterThan(0);
      expect(farthestInBand).toBeLessThan(bandHeight / 2);
      expect(bandHeight).toBeLessThan(height / 2);
    }
  );

  test.each(CHART_SIZES)(
    'given the national dataset then in a chart $width px wide the band leaves the circles about as large as they would be without it',
    ({ width, height }) => {
      // Given
      const { percents, columns } = NATIONAL_INPUT;
      const onlyThoseThatChange = columns.map((column, household) =>
        percents[household] === 0 ? -1 : column
      );
      const changing = percents.findIndex(
        (percent, household) => percent !== 0 && columns[household] >= 0
      );

      // When
      const withBand = layoutChanges({ ...NATIONAL_INPUT, width, height });
      const withoutBand = layoutChanges({
        ...NATIONAL_INPUT,
        columns: onlyThoseThatChange,
        width,
        height,
      });

      // Then
      expect(withBand.bandHeight).toBeGreaterThan(0);
      expect(withoutBand.bandHeight).toBe(0);
      expect(withBand.radius[changing] / withoutBand.radius[changing]).toBeGreaterThan(0.75);
    }
  );

  test('given households with no change in one decile then they fill its column’s width, in a band as tall as they need', () => {
    // Given
    const unchanged = (count: number) =>
      fewChanges([
        { percent: 3, column: 0 },
        ...Array.from({ length: count }, () => ({ percent: 0, column: 4 })),
      ]);

    // When
    const few = layoutChanges(unchanged(5));
    const many = layoutChanges(unchanged(200));

    // Then: the fifth column is from 400 to 500 px
    const places = many.x.subarray(1);
    expect(Math.min(...places)).toBeLessThan(425);
    expect(Math.max(...places)).toBeGreaterThan(475);
    expect(few.bandHeight).toBeGreaterThan(0);
    expect(many.bandHeight).toBeGreaterThan(1.5 * few.bandHeight);
  });

  test('given one household with no change in a decile then it is in the middle of its column and of the band', () => {
    // Given
    const input = fewChanges([
      { percent: 3, column: 0 },
      { percent: 0, column: 4 },
    ]);

    // When
    const { x, y, bandHeight } = layoutChanges(input);

    // Then
    expect(x[1]).toBeCloseTo(450, 3);
    expect(y[1]).toBeCloseTo(percentPosition(0, input.axis, { height: 500, bandHeight }), 3);
  });

  test('given every household changes then there is no band', () => {
    // When
    const { bandHeight } = layoutChanges(
      fewChanges([
        { percent: 3, column: 0 },
        { percent: -2, column: 4 },
      ])
    );

    // Then
    expect(bandHeight).toBe(0);
  });

  test('given far more households with no change than others then the others keep half the chart’s height, and no circles overlap', () => {
    // Given
    const input = fewChanges([
      { percent: 3, column: 0 },
      { percent: -3, column: 0 },
      ...Array.from({ length: 20_000 }, () => ({ percent: 0, column: 0 })),
    ]);

    // When
    const circles = layoutChanges(input);

    // Then
    expect(circles.bandHeight).toBeGreaterThan(input.height / 4);
    expect(circles.bandHeight).toBeLessThanOrEqual(input.height / 2);
    expect(circlesInside(circles, input.width, input.height)).toBe(20_002);
    expect(deepestOverlap(circles, input.width, input.height)).toBeLessThan(0.001);
  });

  test('given households whose largest circle fills its column on a phone then each still has a circle', () => {
    // Given: half the column's width divided and multiplied by the largest circle's share rounds up
    const sizes = [444, 2_001, 1_420, 3_445, 1_485, 2_463];
    const input = {
      ...fewChanges(sizes.map((_, column) => ({ percent: 0, column }))),
      sizes,
      width: 297,
      height: 400,
    };

    // When
    const circles = layoutChanges(input);

    // Then
    expect(circlesInside(circles, input.width, input.height)).toBe(sizes.length);
    expect(Math.max(...circles.radius)).toBeGreaterThan(12);
  });

  test('given large circles just above and just below no change then they don’t overlap the one in the band', () => {
    // Given: an axis from −100% to +100%, on which 0.11% is a few pixels
    const input = fewChanges([
      { percent: 0.11, column: 0 },
      { percent: 0, column: 0 },
      { percent: -0.11, column: 0 },
      { percent: 100, column: 9 },
      { percent: -100, column: 9 },
    ]);
    input.height = 360;

    // When
    const circles = layoutChanges(input);

    // Then
    expect(circles.radius[1]).toBeGreaterThan(5);
    expect(circles.y[0]).toBeLessThan(circles.y[1]);
    expect(circles.y[1]).toBeLessThan(circles.y[2]);
    expect(deepestOverlap(circles, input.width, input.height)).toBeLessThan(0.001);
  });

  test('given a household in no column then it has no circle', () => {
    // When
    const { radius } = layoutChanges(
      fewChanges([
        { percent: 3, column: 0 },
        { percent: 0, column: -1 },
      ])
    );

    // Then
    expect(radius[0]).toBeGreaterThan(0);
    expect(radius[1]).toBe(0);
  });

  test('given households with one percentage in one decile then they spread to both sides of its column', () => {
    // When
    const { x } = layoutChanges(
      fewChanges(Array.from({ length: 60 }, () => ({ percent: 2, column: 4 })))
    );

    // Then: the fifth column's centre is at 450 px
    expect(Math.min(...x)).toBeLessThan(440);
    expect(Math.max(...x)).toBeGreaterThan(460);
  });

  test('given households of different sizes then a circle’s area is in proportion to its size, in the band too', () => {
    // When
    const { radius } = layoutChanges({
      ...fewChanges([
        { percent: -4, column: 0 },
        { percent: 4, column: 9 },
        { percent: 0, column: 5 },
      ]),
      sizes: [100, 400, 900],
    });

    // Then
    expect(radius[1] / radius[0]).toBeCloseTo(2, 5);
    expect(radius[2] / radius[0]).toBeCloseTo(3, 5);
  });

  test('given a large circle at the last mark, and one far past it, then the first is at its percentage and the other not under the mark', () => {
    // Given: one household is far larger than fifty others
    const others = Array.from({ length: 50 }, () => ({ percent: 2, column: 5 }));
    const input = {
      ...fewChanges([{ percent: 100, column: 0 }, { percent: 150, column: 1 }, ...others]),
      sizes: [1_000, 1_000, ...others.map(() => 1)],
    };

    // When
    const { y, radius, bandHeight } = layoutChanges(input);

    // Then
    const lastMark = percentPosition(100, input.axis, { height: input.height, bandHeight });
    expect(radius[0]).toBeGreaterThan(radius[2]);
    expect(y[0]).toBeCloseTo(lastMark, 3);
    expect(y[1]).toBeLessThanOrEqual(lastMark + 0.001);
    expect(y[1] - radius[1]).toBeGreaterThanOrEqual(-0.001);
  });

  test('given no household with a decile then there are no circles', () => {
    // When
    const { radius, bandHeight } = layoutChanges(fewChanges([{ percent: 0, column: -1 }]));

    // Then
    expect([...radius]).toEqual([0]);
    expect(bandHeight).toBe(0);
  });
});

describe('percentAxis', () => {
  const ticksFor = (...percents: number[]) =>
    fewChanges(percents.map((percent) => ({ percent, column: 0 }))).axis.ticks;

  test('given gains and losses then the ticks reach past both', () => {
    expect(ticksFor(-12, 0.4, 6)).toEqual([-20, -10, -5, -2, -1, 0, 1, 2, 5, 10]);
  });

  test('given only gains then the ticks start at zero', () => {
    expect(ticksFor(0.3, 4.8)).toEqual([0, 1, 2, 5]);
  });

  test('given only losses then the ticks end at zero', () => {
    expect(ticksFor(-0.3, -1.5)).toEqual([-2, -1, 0]);
  });

  test('given no change at all then there are ticks on both sides of zero', () => {
    expect(ticksFor()).toEqual([-1, 0, 1]);
  });

  test('given one gain far above thousands of others then the axis fits the others', () => {
    // Given
    const usualGains = Array.from({ length: 5_000 }, () => 1.5);

    // Then
    expect(ticksFor(...usualGains, 300_000)).toEqual([0, 1, 2]);
  });

  test('given changes past 100% then the axis ends there', () => {
    expect(ticksFor(-250, 300_000).at(0)).toBe(-100);
    expect(ticksFor(-250, 300_000).at(-1)).toBe(100);
  });

  test('given changes that equal a mark but for rounding then the axis ends at that mark', () => {
    // Given: 5% up and down, as the division gives them
    const { percents } = householdChanges(
      fewSurveyHouseholds({
        baseline_household_net_income: [33_333, 33_333],
        reform_household_net_income: [33_333 * 1.05, 33_333 * 0.95],
      })
    );
    expect(percents[0]).toBeGreaterThan(5);
    expect(percents[1]).toBeLessThan(-5);

    // Then
    expect(ticksFor(...percents)).toEqual([-5, -2, -1, 0, 1, 2, 5]);
  });

  test('given incomes as API v2 stores them, in 32 bits, that all change by a mark then the axis ends at that mark', () => {
    // Given
    const before = Array.from({ length: 1_000 }, (_, index) => Math.fround(20_000 + 37.13 * index));
    const { percents } = householdChanges(
      fewSurveyHouseholds({
        household_income_decile: before.map(() => 1),
        baseline_household_net_income: before,
        reform_household_net_income: before.map((income) => Math.fround(income * 1.05)),
      })
    );
    expect(percents.filter((percent) => percent > 5).length).toBeGreaterThan(100);

    // Then
    expect(ticksFor(...percents)).toEqual([0, 1, 2, 5]);
  });

  test('given one in a thousand far past the others at each end then the axis leaves those out, and no more', () => {
    // Given: gains and losses of 1.5%, and some of 8%
    const usual = Array.from({ length: 10_000 }, (_, index) => (index % 2 ? 1.5 : -1.5));
    const farOut = (count: number) => Array.from({ length: count }, () => [8, -8]).flat();

    // Then
    expect(ticksFor(...usual, ...farOut(10))).toEqual([-2, -1, 0, 1, 2]);
    expect(ticksFor(...usual, ...farOut(11))).toEqual([-10, -5, -2, -1, 0, 1, 2, 5, 10]);
  });

  test('given many households with no change then the axis counts only the others, one in a thousand of which it leaves out', () => {
    // Given
    const unchanged = Array.from({ length: 10_000 }, () => 0);
    const usual = Array.from({ length: 500 }, () => 1.5);

    // Then
    expect(ticksFor(...unchanged, ...usual, 8)).toEqual([0, 1, 2, 5, 10]);
  });

  test('given a household that is in no column then the axis doesn’t count it', () => {
    // Given
    const { axis } = fewChanges([
      { percent: 1.5, column: 0 },
      { percent: 80, column: -1 },
    ]);

    // Then
    expect(axis.ticks).toEqual([0, 1, 2]);
  });
});

describe('percentPosition', () => {
  const axis = { ticks: [-5, -2, -1, 0, 1, 2, 5] };
  const NO_BAND = { height: 500, bandHeight: 0 };

  test('given the ticks then a larger gain is higher, and a larger loss lower', () => {
    // When
    const positions = axis.ticks.map((tick) => percentPosition(tick, axis, NO_BAND));

    // Then
    expect(positions).toEqual([...positions].sort((first, second) => second - first));
    expect(positions[3]).toBeCloseTo(250, 5);
  });

  test('given the scale then one percent takes more room the nearer it is to zero, above and below', () => {
    // When
    const roomFrom = (nearer: number, farther: number) =>
      Math.abs(percentPosition(nearer, axis, NO_BAND) - percentPosition(farther, axis, NO_BAND));

    // Then
    expect(roomFrom(0, 1)).toBeGreaterThan(1.5 * roomFrom(1, 2));
    expect(roomFrom(1, 2)).toBeGreaterThan(1.5 * roomFrom(4, 5));
    expect(roomFrom(0, -1)).toBeCloseTo(roomFrom(0, 1), 5);
    expect(roomFrom(-4, -5)).toBeCloseTo(roomFrom(4, 5), 5);
  });

  test('given a percentage past either end of the ticks then it is inside the chart, past that tick', () => {
    // When
    const [farGain, lastTick, firstTick, farLoss] = [300_000, 5, -5, -900].map((percent) =>
      percentPosition(percent, axis, NO_BAND)
    );

    // Then
    expect(farGain).toBeGreaterThan(0);
    expect(farGain).toBeLessThan(lastTick);
    expect(farLoss).toBeGreaterThan(firstTick);
    expect(farLoss).toBeLessThan(500);
  });

  test('given a band for no change then zero is in its middle, the gains end at its top edge and the losses start at its bottom edge', () => {
    // When
    const [gain, zero, loss] = [0.0001, 0, -0.0001].map((percent) =>
      percentPosition(percent, axis, { height: 500, bandHeight: 100 })
    );

    // Then
    expect(gain).toBeCloseTo(200, 1);
    expect(zero).toBeCloseTo(250, 5);
    expect(loss).toBeCloseTo(300, 1);
  });

  test('given a band for no change then the first and last marks are where they are without one', () => {
    for (const mark of [-5, 5]) {
      expect(percentPosition(mark, axis, { height: 500, bandHeight: 100 })).toBeCloseTo(
        percentPosition(mark, axis, NO_BAND),
        5
      );
    }
  });
});
