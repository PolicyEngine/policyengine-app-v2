import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';
import { radiusShares } from './circleRadii';

/**
 * Where the chart of households by net income draws each circle. It imports
 * next to no code, so that a Web Worker can run it without the rest of the app.
 */

/** The axis's labelled incomes. */
export const INCOME_TICKS = [
  -10_000, 0, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000,
] as const;

/** Net incomes much smaller than this are evenly spaced; much larger ones are spaced by ratio. */
const EVEN_SPACING_BELOW = 10_000;
/** The room past the first tick and past the last, on the scale's own units: a tenfold income is 2.3. */
const ROOM_PAST_TICKS = 0.6;
/** Kept clear at each side of the chart, in pixels. */
const SIDE_MARGIN = 6;

/** The scale that widens near zero: a logarithm that runs evenly through zero into negative incomes. */
const spaced = (income: number) =>
  Math.sign(income) * Math.log1p(Math.abs(income) / EVEN_SPACING_BELOW);

const FIRST_TICK = spaced(INCOME_TICKS[0]);
const LAST_TICK = spaced(INCOME_TICKS[INCOME_TICKS.length - 1]);

/** How far past the last tick (or, mirrored, the first): ever closer together, and never past the room there is. */
const pastTicks = (distance: number) =>
  ROOM_PAST_TICKS * (1 - Math.exp(-distance / ROOM_PAST_TICKS));

/**
 * An income's place on the axis, in pixels from the left of a chart `width`
 * pixels wide. Every report has the same axis, whatever its households'
 * incomes: past either end of the ticks, incomes draw ever closer together.
 */
export function incomePosition(income: number, width: number): number {
  const place = spaced(income);
  const onScale =
    place < FIRST_TICK
      ? FIRST_TICK - pastTicks(FIRST_TICK - place)
      : place > LAST_TICK
        ? LAST_TICK + pastTicks(place - LAST_TICK)
        : place;
  const least = FIRST_TICK - ROOM_PAST_TICKS;
  const greatest = LAST_TICK + ROOM_PAST_TICKS;
  return SIDE_MARGIN + ((onScale - least) / (greatest - least)) * (width - 2 * SIDE_MARGIN);
}

export interface SwarmInput {
  /** Each household's net income. */
  incomes: ArrayLike<number>;
  /** Each household's size, which its circle's area is in proportion to. */
  sizes: ArrayLike<number>;
  /** The chart's size in pixels. */
  width: number;
  height: number;
}

/** The share of the chart the circles would cover if they fitted at once: where the search for a radius starts. */
const COVERED_SHARE = 0.5;
/** The largest a circle of average size is drawn, in pixels, for a report with few households. */
const GREATEST_AVERAGE_RADIUS = 10;
/** Sideways steps a circle may take from its income's place to lie lower in its stack, in radii. */
const SIDE_STEPS = [0, -0.5, 0.5, -1, 1];
/** The most a circle may step sideways, in pixels: under what a reader can see on the axis. */
const GREATEST_SIDE_STEP = 1.5;
/** The columns that keep how high each stack is are this share of an average radius wide. */
const COLUMN_SHARE_OF_RADIUS = 0.5;
/** Each try shrinks the circles until the tallest stack fits; it takes two to four. */
const GREATEST_TRIES = 40;

/**
 * A repeatable shuffle of the households. The dataset lists its households
 * state by state and largest first in places, and stacking them in that
 * order would sort them by height, which means nothing here.
 */
export function shuffledOrder(count: number): Uint32Array {
  const order = Uint32Array.from({ length: count }, (_, index) => index);
  let state = 1;
  for (let last = count - 1; last > 0; last -= 1) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    const other = Math.floor((state / 2 ** 32) * (last + 1));
    [order[last], order[other]] = [order[other], order[last]];
  }
  return order;
}

/**
 * Places every household's circle at its net income on the axis, stacked
 * above or below the axis where circles would overlap: no two do. A
 * circle's height means nothing else. The circles are as large as lets the
 * tallest stack fit the chart, each with an area in proportion to its
 * household's size.
 *
 * Each circle goes on the shorter of the two stacks at its place, whose
 * heights are kept in narrow columns along the axis. A circle's neighbours
 * are never compared with it one by one, so the time grows with the number
 * of households and not with its square.
 */
export function layoutSwarm({ incomes, sizes, width, height }: SwarmInput): HouseholdCircles {
  const count = incomes.length;
  const circles: HouseholdCircles = {
    x: new Float32Array(count),
    y: new Float32Array(count),
    radius: new Float32Array(count),
  };
  if (count === 0) {
    return circles;
  }

  const places = Float64Array.from(incomes, (income) => incomePosition(income, width));
  /** Each radius as a multiple of the average circle's. */
  const shares = radiusShares(sizes);
  const order = shuffledOrder(count);
  const middle = height / 2;
  stackToFit(
    (averageRadius) => stackCircles(circles, { places, shares, order, averageRadius, width }),
    {
      averageRadius: greatestAverageRadius({
        shares,
        order,
        width,
        height,
        room: Math.min(middle, width / 2),
      }),
      room: middle,
    }
  );
  for (let household = 0; household < count; household += 1) {
    circles.y[household] += middle;
  }
  return circles;
}

/** The average circle's radius to start from, for the households in `order` on a chart of this size, in pixels. */
export function greatestAverageRadius({
  shares,
  order,
  width,
  height,
  room,
}: {
  shares: Float64Array;
  order: ArrayLike<number>;
  width: number;
  height: number;
  /** The most room that the largest circle has by itself. */
  room: number;
}): number {
  let sumOfSquares = 0;
  let largestShare = 0;
  for (let place = 0; place < order.length; place += 1) {
    const share = shares[order[place]];
    sumOfSquares += share ** 2;
    largestShare = Math.max(largestShare, share);
  }
  return Math.min(
    GREATEST_AVERAGE_RADIUS,
    Math.sqrt((COVERED_SHARE * width * height) / (Math.PI * sumOfSquares)),
    room / largestShare
  );
}

/** Stacks the circles, ever smaller, until the tallest stack fits its room. `stack` returns how tall that is. */
export function stackToFit(
  stack: (averageRadius: number) => number,
  { averageRadius: startRadius, room }: { averageRadius: number; room: number }
): void {
  let averageRadius = startRadius;
  let tallestStack = stack(averageRadius);
  for (let tries = 1; tallestStack > room && tries < GREATEST_TRIES; tries += 1) {
    // A stack's height grows with its circles' area: a little less than that, so that it converges.
    averageRadius *= Math.min(0.98, Math.sqrt(room / tallestStack) * 0.995);
    tallestStack = stack(averageRadius);
  }
}

/**
 * Fills `circles` with the circle of each household in `order` at this
 * radius: `x` along the axis, and `y` measured from it. Returns how far from
 * the axis the farthest edge is.
 */
export function stackCircles(
  circles: HouseholdCircles,
  {
    places,
    shares,
    order,
    averageRadius,
    width,
  }: {
    /** Each household's place along the axis, in pixels. */
    places: Float64Array;
    /** Each household's radius, as a multiple of `averageRadius`. */
    shares: Float64Array;
    order: Uint32Array;
    averageRadius: number;
    /** The axis's length, in pixels. */
    width: number;
  }
): number {
  const columnWidth = averageRadius * COLUMN_SHARE_OF_RADIUS;
  const columnCount = Math.ceil(width / columnWidth) + 1;
  // How far the stack above the axis reaches in each column, and the stack below it.
  const reachAbove = new Float64Array(columnCount).fill(-Infinity);
  const reachBelow = new Float64Array(columnCount).fill(-Infinity);
  let tallestStack = 0;

  /** Half the circle's height in a column: at the point of the column nearest its centre. */
  const halfHeightIn = (column: number, centre: number, radius: number) => {
    const left = column * columnWidth;
    const right = left + columnWidth;
    const distance = centre < left ? left - centre : centre > right ? centre - right : 0;
    return Math.sqrt(Math.max(0, radius * radius - distance * distance));
  };

  for (const household of order) {
    const radius = shares[household] * averageRadius;
    const place = Math.min(Math.max(places[household], radius), width - radius);
    let bestCentre = place;
    let bestY = Infinity;
    for (const step of SIDE_STEPS) {
      const centre = place + step * Math.min(radius, GREATEST_SIDE_STEP);
      if (centre < radius || centre > width - radius) {
        continue;
      }
      const firstColumn = Math.floor((centre - radius) / columnWidth);
      const lastColumn = Math.min(columnCount - 1, Math.floor((centre + radius) / columnWidth));
      let above = -Infinity;
      let below = -Infinity;
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        const halfHeight = halfHeightIn(column, centre, radius);
        above = Math.max(above, reachAbove[column] + halfHeight);
        below = Math.max(below, reachBelow[column] + halfHeight);
      }
      const onAxis = above <= 0 || below <= 0;
      const y = onAxis ? 0 : above <= below ? -above : below;
      if (Math.abs(y) < Math.abs(bestY)) {
        bestY = y;
        bestCentre = centre;
      }
      if (onAxis) {
        break;
      }
    }
    const firstColumn = Math.floor((bestCentre - radius) / columnWidth);
    const lastColumn = Math.min(columnCount - 1, Math.floor((bestCentre + radius) / columnWidth));
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const halfHeight = halfHeightIn(column, bestCentre, radius);
      reachAbove[column] = Math.max(reachAbove[column], halfHeight - bestY);
      reachBelow[column] = Math.max(reachBelow[column], halfHeight + bestY);
    }
    circles.x[household] = bestCentre;
    circles.y[household] = bestY;
    circles.radius[household] = radius;
    tallestStack = Math.max(tallestStack, Math.abs(bestY) + radius);
  }
  return tallestStack;
}
