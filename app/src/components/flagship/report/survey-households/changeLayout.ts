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

/** The most of the chart's height that the pile of a decile's households with no change can take. */
const GREATEST_PILE_SHARE = 0.4;

/** Kept clear between the tallest pile and each edge of the band, in pixels. */
const BAND_MARGIN = 6;

/** Each circle of a pile goes this share of the pile's width on from the one before: any number of them spread evenly. */
const PILE_STEP = (Math.sqrt(5) - 1) / 2;

export interface PercentAxis {
  /** The labelled percentages, from the lowest. Zero is always one. */
  ticks: number[];
}

/**
 * The axis for the households that have a column and whose net income
 * changes: from the nearest tick below their losses to the nearest above
 * their gains. Most reforms change net incomes by a few percent, and some by
 * a tenth of one, so an axis that is the same for all of them would leave
 * most charts nearly flat.
 */
export function percentAxis({ percents, columns }: HouseholdChanges): PercentAxis {
  const changes = percents
    .filter((percent, household) => columns[household] >= 0 && percent !== 0)
    .sort();
  if (changes.length === 0) {
    return { ticks: [-1, 0, 1] };
  }
  const pastEachEnd = Math.floor(changes.length * SHARE_PAST_TICKS);
  const least = Math.min(0, changes[pastEachEnd]);
  const greatest = Math.max(0, changes[changes.length - 1 - pastEachEnd]);
  const first = PERCENT_TICKS.findLastIndex((tick) => tick <= least + ROUNDING);
  const last = PERCENT_TICKS.findIndex((tick) => tick >= greatest - ROUNDING);
  return {
    ticks: PERCENT_TICKS.slice(Math.max(first, 0), last < 0 ? PERCENT_TICKS.length : last + 1),
  };
}

/** The scale that widens near zero, as the chart by income's does: changes much under 1% are evenly spaced. */
const spaced = (percent: number) => Math.sign(percent) * Math.log1p(Math.abs(percent));

export interface PercentAxisSize {
  /** The chart's height, in pixels. */
  height: number;
  /**
   * How much of it the band of the households with no change takes, in
   * pixels. The axis breaks there: gains end at the band's top edge, and
   * losses start at its bottom edge. 0 for no band.
   */
  bandHeight: number;
}

/**
 * A percentage's place on the axis, in pixels from the top of the chart. 0%
 * is in the middle of the band. Past either end of the ticks, percentages
 * draw ever closer together.
 */
export function percentPosition(
  percent: number,
  axis: PercentAxis,
  { height, bandHeight }: PercentAxisSize
): number {
  const bandAbove = percent > 0 ? 0 : percent < 0 ? bandHeight : bandHeight / 2;
  return positionOnScale(percent, axis, height - bandHeight) + bandAbove;
}

/** The same on an axis `height` pixels tall that has no band. */
function positionOnScale(percent: number, { ticks }: PercentAxis, height: number): number {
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

/** The circles, with the height in pixels of the band that those with no change are in: 0 for none. */
export interface ChangeCircles extends HouseholdCircles {
  bandHeight: number;
}

/**
 * Places each household's circle in its decile's column. One whose net
 * income changes goes at its percentage on the axis, and to either side of
 * the column's middle where circles would overlap: no two do. How far to the
 * side means nothing else.
 *
 * Most reforms leave most households with no change. At one height they
 * would form a row so long that every circle shrinks to nothing, so they pile
 * up across the column instead, in a band of the chart at 0%. How high in the
 * band means nothing. The band is as tall as the tallest pile needs.
 *
 * One scale sizes every circle, as large as lets the widest column and the
 * tallest pile fit. A household with no column has no circle: its radius is 0.
 */
export function layoutChanges({
  percents,
  columns,
  axis,
  sizes,
  width,
  height,
}: ChangeLayoutInput): ChangeCircles {
  const count = percents.length;
  const circles: ChangeCircles = {
    x: new Float32Array(count),
    y: new Float32Array(count),
    radius: new Float32Array(count),
    bandHeight: 0,
  };
  const order = shuffledOrder(count).filter((household) => columns[household] >= 0);
  if (order.length === 0) {
    return circles;
  }
  const byColumn = (households: Uint32Array) =>
    Array.from({ length: DECILE_COUNT }, (_, column) =>
      households.filter((household) => columns[household] === column)
    );
  const changedOrders = byColumn(order.filter((household) => percents[household] !== 0));
  const pileOrders = byColumn(order.filter((household) => percents[household] === 0));
  const shares = radiusShares(sizes);
  const largestShare = order.reduce(
    (largest, household) => Math.max(largest, shares[household]),
    0
  );
  const columnWidth = (width / DECILE_COUNT) * COLUMN_FILL;
  const halfColumn = columnWidth / 2;
  const greatestHalfPile = (height * GREATEST_PILE_SHARE) / 2;

  /** How far across its column each circle of a pile is. */
  const pilePlaces = new Float64Array(count);
  for (const pileOrder of pileOrders) {
    pileOrder.forEach((household, index) => {
      pilePlaces[household] = ((0.5 + index * PILE_STEP) % 1) * columnWidth;
    });
  }

  /** Stacks each column's circles along an axis of this length. Returns how far from it the farthest edge is. */
  const stackEach = (
    orders: Uint32Array[],
    places: Float64Array,
    averageRadius: number,
    axisLength: number
  ) =>
    Math.max(
      ...orders.map((columnOrder) =>
        stackCircles(circles, {
          places,
          shares,
          order: columnOrder,
          averageRadius,
          width: axisLength,
        })
      )
    );

  stackToFit(
    (averageRadius) => {
      const halfPile = stackEach(pileOrders, pilePlaces, averageRadius, columnWidth);
      if (halfPile > greatestHalfPile) {
        return (halfPile / greatestHalfPile) * halfColumn;
      }
      // A circle just past no change can reach into the band by its radius: the piles start farther in.
      circles.bandHeight =
        halfPile > 0 ? 2 * (halfPile + largestShare * averageRadius + BAND_MARGIN) : 0;
      const places = Float64Array.from(percents, (percent) =>
        percentPosition(percent, axis, { height, bandHeight: circles.bandHeight })
      );
      // A column is the chart by income's stack on its side: its axis runs down the chart.
      const halfWidest = stackEach(changedOrders, places, averageRadius, height);
      // Smaller circles also make the band lower, which gives the columns more height. The average of
      // the widest column and of the room, each by its height, allows for that, so the circles don't
      // shrink more than they must. It is over the room exactly when the widest column is.
      const columnsHeight = height - circles.bandHeight;
      const pilesHeight = 2 * halfPile;
      return (
        (halfWidest * columnsHeight + halfColumn * pilesHeight) / (columnsHeight + pilesHeight)
      );
    },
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

  const middleOfBand = percentPosition(0, axis, { height, bandHeight: circles.bandHeight });
  for (const household of order) {
    const middleOfColumn = columnCentre(columns[household]) * width;
    const alongAxis = circles.x[household];
    const fromAxis = circles.y[household];
    if (percents[household] === 0) {
      circles.x[household] = middleOfColumn - halfColumn + alongAxis;
      circles.y[household] = middleOfBand + fromAxis;
    } else {
      circles.x[household] = middleOfColumn + fromAxis;
      circles.y[household] = alongAxis;
    }
  }
  return circles;
}
