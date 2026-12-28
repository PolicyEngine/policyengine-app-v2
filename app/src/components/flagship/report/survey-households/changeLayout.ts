import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';
import type { HouseholdChanges } from '@/components/flagship/report/survey-households/householdValues';
import { radiusShares } from './circleRadii';
import { greatestAverageRadius, shuffledOrder, stackCircles, stackToFit } from './swarmLayout';

/**
 * Where the chart of households by change in net income draws each circle.
 * It imports next to no code, so that a Web Worker can run it without the
 * rest of the app.
 */

/** The chart has a column for each decile. */
export const DECILE_COUNT = 10;

/** The percentages that an axis can label. */
const PERCENT_TICKS = [-100, -50, -20, -10, -5, -2, -1, 0, 1, 2, 5, 10, 20, 50, 100];

/** The share of the changes that the axis fits at each end. The few beyond it draw past its last tick. */
const SHARE_PAST_TICKS = 0.001;

/** How far past a tick a change still counts as at it: API v2's incomes are 32-bit numbers, so "5%" can be 5.000009. */
const ROUNDING = 1e-4;

/** The room past the first tick and past the last, in pixels. The largest circle fits it, so that one at a tick is drawn there. */
const ROOM_PAST_TICKS = 14;

/** The share of a column's width that its circles can fill: the rest is between the columns. */
const COLUMN_FILL = 0.88;

export interface PercentAxis {
  /** The labelled percentages, from the lowest. Zero is always one. */
  ticks: number[];
}

/**
 * The axis for the households that have a column: from the nearest tick
 * below their losses to the nearest above their gains. Most reforms change
 * net incomes by a few percent, and some by a tenth of one, so an axis that
 * is the same for all of them would leave most charts nearly flat.
 */
export function percentAxis({ percents, columns }: HouseholdChanges): PercentAxis {
  const drawn = percents.filter((_, household) => columns[household] >= 0).sort();
  if (drawn.length === 0) {
    return { ticks: [-1, 0, 1] };
  }
  const pastEachEnd = Math.floor(drawn.length * SHARE_PAST_TICKS);
  const least = Math.min(0, drawn[pastEachEnd]);
  const greatest = Math.max(0, drawn[drawn.length - 1 - pastEachEnd]);
  const first = PERCENT_TICKS.findLastIndex((tick) => tick <= least + ROUNDING);
  const last = PERCENT_TICKS.findIndex((tick) => tick >= greatest - ROUNDING);
  return {
    ticks: PERCENT_TICKS.slice(Math.max(first, 0), last < 0 ? PERCENT_TICKS.length : last + 1),
  };
}

/** The scale that widens near zero, as the chart by income's does: changes much under 1% are evenly spaced. */
const spaced = (percent: number) => Math.sign(percent) * Math.log1p(Math.abs(percent));

/**
 * A percentage's place on the axis, in pixels from the top of a chart
 * `height` pixels tall. Past either end of the ticks, percentages draw ever
 * closer together.
 */
export function percentPosition(percent: number, { ticks }: PercentAxis, height: number): number {
  const place = spaced(percent);
  const lowest = spaced(ticks[0]);
  const highest = spaced(ticks[ticks.length - 1]);
  const pastTicks = (distance: number) => ROOM_PAST_TICKS * (1 - Math.exp(-distance));
  if (place > highest) {
    return ROOM_PAST_TICKS - pastTicks(place - highest);
  }
  if (place < lowest) {
    return height - ROOM_PAST_TICKS + pastTicks(lowest - place);
  }
  return (
    ROOM_PAST_TICKS + ((highest - place) / (highest - lowest)) * (height - 2 * ROOM_PAST_TICKS)
  );
}

/** The middle of a decile's column, as a share of the chart's width. */
export const columnCentre = (column: number) => (column + 0.5) / DECILE_COUNT;

export interface ChangeLayoutInput extends HouseholdChanges {
  axis: PercentAxis;
  /** Each household's size, which its circle's area is in proportion to. */
  sizes: ArrayLike<number>;
  /** The chart's size in pixels. */
  width: number;
  height: number;
}

/**
 * Places each household's circle in its decile's column, at its percentage
 * on the axis, and to either side of the column's middle where circles would
 * overlap: no two do. How far to the side means nothing else. One scale sizes
 * every column's circles, as large as lets the widest column fit. A household
 * with no column has no circle: its radius is 0.
 */
export function layoutChanges({
  percents,
  columns,
  axis,
  sizes,
  width,
  height,
}: ChangeLayoutInput): HouseholdCircles {
  const count = percents.length;
  const circles: HouseholdCircles = {
    x: new Float32Array(count),
    y: new Float32Array(count),
    radius: new Float32Array(count),
  };
  const order = shuffledOrder(count).filter((household) => columns[household] >= 0);
  if (order.length === 0) {
    return circles;
  }
  const orderOfColumn = Array.from({ length: DECILE_COUNT }, (_, column) =>
    order.filter((household) => columns[household] === column)
  );
  const places = Float64Array.from(percents, (percent) => percentPosition(percent, axis, height));
  const shares = radiusShares(sizes);
  const halfColumn = (width / DECILE_COUNT / 2) * COLUMN_FILL;

  // Each column is the chart by income's stack on its side: its axis runs down the chart.
  stackToFit(
    (averageRadius) =>
      orderOfColumn.reduce(
        (widest, columnOrder) =>
          Math.max(
            widest,
            stackCircles(circles, {
              places,
              shares,
              order: columnOrder,
              averageRadius,
              width: height,
            })
          ),
        0
      ),
    {
      averageRadius: greatestAverageRadius({
        shares,
        order,
        width,
        height,
        room: Math.min(halfColumn, ROOM_PAST_TICKS),
      }),
      room: halfColumn,
    }
  );
  for (const household of order) {
    const alongAxis = circles.x[household];
    circles.x[household] = columnCentre(columns[household]) * width + circles.y[household];
    circles.y[household] = alongAxis;
  }
  return circles;
}
