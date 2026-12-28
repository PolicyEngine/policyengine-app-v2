import { describe, expect, test } from 'vitest';
import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';
import {
  INCOME_TICKS,
  incomePosition,
  layoutSwarm,
} from '@/components/flagship/report/survey-households/swarmLayout';
import {
  fewSurveyHouseholds,
  NATIONAL_HOUSEHOLD_COUNT,
  nationalSurveyHouseholds,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

const NATIONAL = nationalSurveyHouseholds();
const NATIONAL_INCOMES = NATIONAL.baseline_household_net_income;
const NATIONAL_WEIGHTS = NATIONAL.household_weight;

/** A phone 375 px wide, whose chart is at its least height, and a wide window's chart at its greatest. */
const CHART_SIZES = [
  { width: 375, height: 360 },
  { width: 1200, height: 720 },
];

/** How far a circle's centre may be from its income's place, in pixels, so that it fills a gap beside it. */
const GREATEST_SIDE_STEP = 1.5;

/** The circles drawn inside the chart: each with a place, a radius above zero, and none of it outside. */
function circlesInside({ x, y, radius }: HouseholdCircles, width: number, height: number): number {
  let count = 0;
  for (let index = 0; index < radius.length; index += 1) {
    const inside =
      radius[index] > 0 &&
      x[index] - radius[index] >= -0.01 &&
      x[index] + radius[index] <= width + 0.01 &&
      y[index] - radius[index] >= -0.01 &&
      y[index] + radius[index] <= height + 0.01;
    if (inside) {
      count += 1;
    }
  }
  return count;
}

/**
 * The deepest that any two circles reach into each other, in pixels: 0 where
 * none overlap. Only circles in neighbouring cells of a grid can touch, since
 * a cell is as wide as the largest circle.
 */
function deepestOverlap({ x, y, radius }: HouseholdCircles, width: number, height: number): number {
  const cellSize = 2 * radius.reduce((largest, value) => Math.max(largest, value), 0);
  const columns = Math.ceil(width / cellSize) + 2;
  const rows = Math.ceil(height / cellSize) + 2;
  const cells: number[][] = Array.from({ length: columns * rows }, () => []);
  let deepest = 0;
  for (let circle = 0; circle < radius.length; circle += 1) {
    const cell =
      (Math.floor(y[circle] / cellSize) + 1) * columns + Math.floor(x[circle] / cellSize) + 1;
    for (const rowAbove of [-columns, 0, columns]) {
      for (let near = cell + rowAbove - 1; near <= cell + rowAbove + 1; near += 1) {
        for (const other of cells[near] ?? []) {
          const distance = Math.hypot(x[circle] - x[other], y[circle] - y[other]);
          deepest = Math.max(deepest, radius[circle] + radius[other] - distance);
        }
      }
    }
    cells[cell].push(circle);
  }
  return deepest;
}

/** Whether two layouts put every circle in the same place at the same size. */
const areSame = (first: HouseholdCircles, second: HouseholdCircles) =>
  (['x', 'y', 'radius'] as const).every((list) =>
    first[list].every((value, index) => value === second[list][index])
  );

// Each layout of the national dataset takes about a tenth of a second, and many times that on a busy computer.
describe('layoutSwarm', { timeout: 30_000 }, () => {
  test.each(CHART_SIZES)(
    'given the national dataset’s households then a chart $width px wide has one circle inside it for each',
    ({ width, height }) => {
      // When
      const circles = layoutSwarm({
        incomes: NATIONAL_INCOMES,
        sizes: NATIONAL_WEIGHTS,
        width,
        height,
      });

      // Then
      expect(circles.radius).toHaveLength(NATIONAL_HOUSEHOLD_COUNT);
      expect(circlesInside(circles, width, height)).toBe(NATIONAL_HOUSEHOLD_COUNT);
    }
  );

  test.each(CHART_SIZES)(
    'given the national dataset’s households then no two circles overlap in a chart $width px wide',
    ({ width, height }) => {
      // When
      const circles = layoutSwarm({
        incomes: NATIONAL_INCOMES,
        sizes: NATIONAL_WEIGHTS,
        width,
        height,
      });

      // Then: within what single-precision numbers round off
      expect(deepestOverlap(circles, width, height)).toBeLessThan(0.001);
    }
  );

  test('given the national dataset’s households then each circle is at its net income', () => {
    // Given
    const { width, height } = CHART_SIZES[0];

    // When
    const { x, radius } = layoutSwarm({
      incomes: NATIONAL_INCOMES,
      sizes: NATIONAL_WEIGHTS,
      width,
      height,
    });

    // Then
    const farthest = NATIONAL_INCOMES.reduce(
      (distance, income, index) =>
        Math.max(distance, Math.abs(x[index] - incomePosition(income, width)) - radius[index]),
      0
    );
    expect(farthest).toBeLessThanOrEqual(GREATEST_SIDE_STEP);
  });

  test('given the national dataset’s households then the tallest stack uses the chart’s height', () => {
    // Given
    const { width, height } = CHART_SIZES[1];

    // When
    const { y } = layoutSwarm({
      incomes: NATIONAL_INCOMES,
      sizes: NATIONAL_WEIGHTS,
      width,
      height,
    });

    // Then
    const highest = y.reduce((least, value) => Math.min(least, value), height);
    const lowest = y.reduce((greatest, value) => Math.max(greatest, value), 0);
    expect(lowest - highest).toBeGreaterThan(0.9 * height);
  });

  test('given households of different sizes then a circle’s area is in proportion to its size', () => {
    // When
    const { radius } = layoutSwarm({
      incomes: [0, 50_000, 500_000],
      sizes: [100, 400, 900],
      width: 1200,
      height: 720,
    });

    // Then
    expect(radius[1] / radius[0]).toBeCloseTo(2, 5);
    expect(radius[2] / radius[0]).toBeCloseTo(3, 5);
  });

  test('given households all the same size then every circle is the same size', () => {
    // When
    const { radius } = layoutSwarm({
      incomes: NATIONAL_INCOMES,
      sizes: NATIONAL_INCOMES.map(() => 1),
      width: 1200,
      height: 720,
    });

    // Then
    expect(new Set(radius).size).toBe(1);
  });

  test('given a household that represents nobody then it still has a circle', () => {
    // Given
    const households = fewSurveyHouseholds();

    // When
    const circles = layoutSwarm({
      incomes: households.baseline_household_net_income,
      sizes: households.household_weight,
      width: 375,
      height: 360,
    });

    // Then
    expect(circlesInside(circles, 375, 360)).toBe(households.household_count);
  });

  test('given households of one net income then they stack above and below the axis', () => {
    // When
    const { x, y } = layoutSwarm({
      incomes: Array.from({ length: 200 }, () => 50_000),
      sizes: Array.from({ length: 200 }, () => 1),
      width: 375,
      height: 360,
    });

    // Then
    expect([...y].filter((value) => value < 179)).not.toHaveLength(0);
    expect([...y].filter((value) => value > 181)).not.toHaveLength(0);
    expect(Math.max(...x) - Math.min(...x)).toBeLessThan(10);
  });

  test('given the same households twice then the circles are in the same places', () => {
    // Given
    const input = { incomes: NATIONAL_INCOMES, sizes: NATIONAL_WEIGHTS, width: 375, height: 360 };

    // When
    const [first, second] = [layoutSwarm(input), layoutSwarm(input)];

    // Then
    expect(areSame(first, second)).toBe(true);
  });

  test('given no households then there are no circles', () => {
    // When
    const { x, y, radius } = layoutSwarm({ incomes: [], sizes: [], width: 375, height: 360 });

    // Then
    expect([x.length, y.length, radius.length]).toEqual([0, 0, 0]);
  });
});

describe('incomePosition', () => {
  test('given the ticks then they run from left to right, far enough apart to label on a phone', () => {
    // Given
    const chartWidthOnAPhone = 341;

    // When
    const positions = INCOME_TICKS.map((income) => incomePosition(income, chartWidthOnAPhone));

    // Then
    expect(INCOME_TICKS).toEqual([
      -10_000, 0, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000,
    ]);
    const gaps = positions.slice(1).map((position, index) => position - positions[index]);
    expect(Math.min(...gaps)).toBeGreaterThan(26);
  });

  test('given an income past either end of the ticks then it is inside the chart, past that tick', () => {
    // When
    const [farBelow, firstTick, lastTick, farAbove] = [
      -990_149, -10_000, 1_000_000, 50_000_000,
    ].map((income) => incomePosition(income, 1200));

    // Then
    expect(farBelow).toBeGreaterThan(0);
    expect(farBelow).toBeLessThan(firstTick);
    expect(farAbove).toBeGreaterThan(lastTick);
    expect(farAbove).toBeLessThan(1200);
  });
});
