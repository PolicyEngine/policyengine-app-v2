import { describe, expect, test } from 'vitest';
import {
  createNearestHouseholdSearch,
  drawHouseholdCircles,
  type HouseholdCircles,
} from '@/components/flagship/report/survey-households/householdCircles';
import { layoutSwarm } from '@/components/flagship/report/survey-households/swarmLayout';
import { recordingCanvasContext } from '@/tests/fixtures/components/flagship/report/survey-households/householdChartMocks';
import { nationalSurveyHouseholds } from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

const CHART = { width: 375, height: 360 };

/** Three circles in a row, and a larger one far from them. */
const FOUR_CIRCLES: HouseholdCircles = {
  x: Float32Array.of(20, 30, 40, 200),
  y: Float32Array.of(100, 100, 100, 180),
  radius: Float32Array.of(2, 2, 2, 20),
};

/** How far a point is from a circle's edge: 0 inside it. */
const distanceToCircle = (
  { x, y, radius }: HouseholdCircles,
  index: number,
  pointX: number,
  pointY: number
) => Math.max(0, Math.hypot(x[index] - pointX, y[index] - pointY) - radius[index]);

describe('createNearestHouseholdSearch', { timeout: 30_000 }, () => {
  test('given a point beside a circle then it finds that household', () => {
    // Given
    const nearestHousehold = createNearestHouseholdSearch(FOUR_CIRCLES);

    // Then
    expect(nearestHousehold(31, 104, 12)).toBe(1);
  });

  test('given a point inside a large circle, far from its centre, then it finds that household', () => {
    // Given
    const nearestHousehold = createNearestHouseholdSearch(FOUR_CIRCLES);

    // Then
    expect(nearestHousehold(182, 180, 1)).toBe(3);
  });

  test('given a point farther from every circle than allowed then it finds none', () => {
    // Given
    const nearestHousehold = createNearestHouseholdSearch(FOUR_CIRCLES);

    // Then
    expect(nearestHousehold(100, 20, 12)).toBeNull();
  });

  test('given no households then it finds none', () => {
    // Given
    const nearestHousehold = createNearestHouseholdSearch({
      x: new Float32Array(0),
      y: new Float32Array(0),
      radius: new Float32Array(0),
    });

    // Then
    expect(nearestHousehold(10, 10, 100)).toBeNull();
  });

  test('given the national dataset’s circles then it finds a household as near as any', () => {
    // Given
    const households = nationalSurveyHouseholds();
    const circles = layoutSwarm({
      incomes: households.baseline_household_net_income,
      sizes: households.household_weight,
      ...CHART,
    });
    const nearestHousehold = createNearestHouseholdSearch(circles);
    const greatestDistance = 24;

    for (let pointX = 5; pointX < CHART.width; pointX += 73) {
      for (let pointY = 5; pointY < CHART.height; pointY += 70) {
        // When
        const found = nearestHousehold(pointX, pointY, greatestDistance);

        // Then
        let leastDistance = Infinity;
        for (let index = 0; index < circles.radius.length; index += 1) {
          leastDistance = Math.min(leastDistance, distanceToCircle(circles, index, pointX, pointY));
        }
        if (leastDistance > greatestDistance) {
          expect(found).toBeNull();
        } else {
          expect(distanceToCircle(circles, found!, pointX, pointY)).toBeCloseTo(leastDistance, 4);
        }
      }
    }
  });
});

describe('a household that a chart leaves out', () => {
  const LEFT_OUT_AT_CORNER = {
    x: Float32Array.of(0, 100),
    y: Float32Array.of(0, 100),
    radius: Float32Array.of(0, 5),
  };

  test('given it has a radius of 0 then no search finds it', () => {
    // When
    const nearest = createNearestHouseholdSearch(LEFT_OUT_AT_CORNER);

    // Then
    expect(nearest(1, 1, 12)).toBeNull();
    expect(nearest(100, 100, 12)).toBe(1);
  });

  test('given it has a radius of 0 then it is not drawn', () => {
    // Given
    const canvas = recordingCanvasContext();

    // When
    drawHouseholdCircles(canvas.context, LEFT_OUT_AT_CORNER, {
      classes: [{ label: 'All', colour: 'teal' }],
      classOf: Uint8Array.of(0, 0),
    });

    // Then
    expect(canvas.circleCount()).toBe(1);
  });
});

describe('drawHouseholdCircles', () => {
  test('given the part of the chart in view then it draws the circles at least partly in it, and no others', () => {
    // Given
    const canvas = recordingCanvasContext();
    const colours = {
      classes: [{ label: 'All', colour: 'teal' }],
      classOf: Uint8Array.of(0, 0, 0, 0),
    };

    // When: the second circle is all in view, and the large one only at its edge
    drawHouseholdCircles(canvas.context, FOUR_CIRCLES, colours, {
      left: 25,
      top: 0,
      right: 35,
      bottom: 400,
    });
    const inNarrowView = canvas.circleCount();
    drawHouseholdCircles(canvas.context, FOUR_CIRCLES, colours, {
      left: 100,
      top: 0,
      right: 185,
      bottom: 400,
    });

    // Then
    expect(inNarrowView).toBe(1);
    expect(canvas.circleCount() - inNarrowView).toBe(1);
  });

  test('given households of two colours then it draws each household’s circle, in one path per colour', () => {
    // Given
    const { context, circlesByColour } = recordingCanvasContext();

    // When
    drawHouseholdCircles(context, FOUR_CIRCLES, {
      classes: [
        { label: 'Gain', colour: '#111111' },
        { label: 'No change', colour: '#222222' },
        { label: 'Loss', colour: '#333333' },
      ],
      classOf: Uint8Array.of(0, 2, 0, 2),
    });

    // Then
    expect(circlesByColour()).toEqual([
      ['#111111', 2],
      ['#333333', 2],
    ]);
  });

  test('given a background colour then its circles are drawn first, under the edges of the others', () => {
    // Given
    const { context, circlesByColour } = recordingCanvasContext();

    // When
    drawHouseholdCircles(context, FOUR_CIRCLES, {
      classes: [
        { label: 'Gain', colour: '#111111' },
        { label: 'No change', colour: '#222222', isBackground: true },
        { label: 'Loss', colour: '#333333' },
      ],
      classOf: Uint8Array.of(0, 1, 0, 2),
    });

    // Then
    expect(circlesByColour()).toEqual([
      ['#222222', 1],
      ['#111111', 2],
      ['#333333', 1],
    ]);
  });
});
