import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';

/**
 * Where the chart of households by net income draws each circle. It imports
 * no code, so that a Web Worker can run it without the rest of the app.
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
/** A circle's least radius, as a share of the average circle's, so that a household of no weight still shows. */
const LEAST_RADIUS_SHARE = 0.35;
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
function shuffledOrder(count: number): Uint32Array {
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
  let totalSize = 0;
  for (let household = 0; household < count; household += 1) {
    totalSize += sizes[household];
  }
  const averageSize = totalSize > 0 ? totalSize / count : 1;
  /** Each radius as a multiple of the average circle's. */
  const radiusShares = Float64Array.from(sizes, (size) =>
    Math.max(LEAST_RADIUS_SHARE, Math.sqrt(size / averageSize))
  );
  let sumOfSquares = 0;
  let largestShare = 0;
  for (let household = 0; household < count; household += 1) {
    sumOfSquares += radiusShares[household] ** 2;
    largestShare = Math.max(largestShare, radiusShares[household]);
  }

  const order = shuffledOrder(count);
  const middle = height / 2;
  let averageRadius = Math.min(
    GREATEST_AVERAGE_RADIUS,
    Math.sqrt((COVERED_SHARE * width * height) / (Math.PI * sumOfSquares)),
    // The largest circle fits the chart by itself.
    Math.min(middle, width / 2) / largestShare
  );
  let tallestStack = stackCircles(circles, { places, radiusShares, order, averageRadius, width });
  for (let tries = 1; tallestStack > middle && tries < GREATEST_TRIES; tries += 1) {
    // A stack's height grows with its circles' area: a little less than that, so that it converges.
    averageRadius *= Math.min(0.98, Math.sqrt(middle / tallestStack) * 0.995);
    tallestStack = stackCircles(circles, { places, radiusShares, order, averageRadius, width });
  }
  for (let household = 0; household < count; household += 1) {
    circles.y[household] += middle;
  }
  return circles;
}

/**
 * Fills `circles` with every household's circle at this radius, `y` measured
 * from the axis, and returns how far from the axis the farthest edge is.
 */
function stackCircles(
  circles: HouseholdCircles,
  {
    places,
    radiusShares,
    order,
    averageRadius,
    width,
  }: {
    places: Float64Array;
    radiusShares: Float64Array;
    order: Uint32Array;
    averageRadius: number;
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
    const radius = radiusShares[household] * averageRadius;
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
