import type { HouseholdColours } from '@/components/flagship/report/survey-households/householdValues';

/**
 * Where a chart draws each household's circle: one value per household in
 * each list, in the households' order, from the chart's top left corner. In
 * pixels, or in a map's own units for a chart on a map, as are the places and
 * distances below. A household that the chart leaves out has a radius of 0.
 */
export interface HouseholdCircles {
  x: Float32Array;
  y: Float32Array;
  radius: Float32Array;
}

const FULL_CIRCLE = 2 * Math.PI;

/** The part of a chart that is on the page, for one that zooms and moves. */
export interface CirclesInView {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Draws every household's circle, or those at least partly in `view`: one
 * path for each colour, since a canvas fills one path of thousands of circles
 * far faster than as many paths.
 */
export function drawHouseholdCircles(
  context: CanvasRenderingContext2D,
  { x, y, radius }: HouseholdCircles,
  { classes, classOf }: HouseholdColours,
  view?: CirclesInView
): void {
  const isInView = (household: number) =>
    radius[household] > 0 &&
    (!view ||
      (x[household] + radius[household] > view.left &&
        x[household] - radius[household] < view.right &&
        y[household] + radius[household] > view.top &&
        y[household] - radius[household] < view.bottom));
  const householdsOf: number[][] = classes.map(() => []);
  classOf.forEach((classIndex, household) => {
    if (isInView(household)) {
      householdsOf[classIndex].push(household);
    }
  });
  const classIndices = [...classes.keys()];
  const drawingOrder = [
    ...classIndices.filter((classIndex) => classes[classIndex].isBackground),
    ...classIndices.filter((classIndex) => !classes[classIndex].isBackground),
  ];
  for (const classIndex of drawingOrder) {
    const households = householdsOf[classIndex];
    if (households.length === 0) {
      continue;
    }
    context.beginPath();
    for (const household of households) {
      context.moveTo(x[household] + radius[household], y[household]);
      context.arc(x[household], y[household], radius[household], 0, FULL_CIRCLE);
    }
    context.fillStyle = classes[classIndex].colour;
    context.fill();
  }
}

/** Finds the household whose circle is nearest a point, at most `greatestDistance` from its edge. */
export type NearestHouseholdSearch = (
  pointX: number,
  pointY: number,
  greatestDistance: number
) => number | null;

/** The side of a cell of the search's grid. */
const CELL_SIZE = 8;

/**
 * A search for the household under a pointer or a finger. The chart is split
 * into a grid of cells, each with the circles whose centres are in it, so a
 * search looks only at the cells around its point.
 */
export function createNearestHouseholdSearch({
  x,
  y,
  radius,
}: HouseholdCircles): NearestHouseholdSearch {
  const count = radius.length;
  if (count === 0) {
    return () => null;
  }
  let largestRadius = 0;
  let lastColumn = 0;
  let lastRow = 0;
  for (let household = 0; household < count; household += 1) {
    largestRadius = Math.max(largestRadius, radius[household]);
    lastColumn = Math.max(lastColumn, Math.floor(x[household] / CELL_SIZE));
    lastRow = Math.max(lastRow, Math.floor(y[household] / CELL_SIZE));
  }
  const columnCount = lastColumn + 1;
  const cellOf = (household: number) =>
    Math.max(0, Math.floor(y[household] / CELL_SIZE)) * columnCount +
    Math.max(0, Math.floor(x[household] / CELL_SIZE));

  // The households sorted by cell: those of cell c are from firstOfCell[c] up to firstOfCell[c + 1].
  const firstOfCell = new Uint32Array(columnCount * (lastRow + 1) + 1);
  for (let household = 0; household < count; household += 1) {
    firstOfCell[cellOf(household) + 1] += 1;
  }
  for (let cell = 1; cell < firstOfCell.length; cell += 1) {
    firstOfCell[cell] += firstOfCell[cell - 1];
  }
  const nextFreePlace = firstOfCell.slice();
  const householdsByCell = new Uint32Array(count);
  for (let household = 0; household < count; household += 1) {
    const cell = cellOf(household);
    householdsByCell[nextFreePlace[cell]] = household;
    nextFreePlace[cell] += 1;
  }

  return (pointX, pointY, greatestDistance) => {
    const reach = greatestDistance + largestRadius;
    const firstColumn = Math.max(0, Math.floor((pointX - reach) / CELL_SIZE));
    const lastNearColumn = Math.min(lastColumn, Math.floor((pointX + reach) / CELL_SIZE));
    const firstRow = Math.max(0, Math.floor((pointY - reach) / CELL_SIZE));
    const lastNearRow = Math.min(lastRow, Math.floor((pointY + reach) / CELL_SIZE));
    let nearest: number | null = null;
    let leastDistance = greatestDistance;
    for (let row = firstRow; row <= lastNearRow; row += 1) {
      for (let column = firstColumn; column <= lastNearColumn; column += 1) {
        const cell = row * columnCount + column;
        for (let place = firstOfCell[cell]; place < firstOfCell[cell + 1]; place += 1) {
          const household = householdsByCell[place];
          const distance =
            Math.hypot(x[household] - pointX, y[household] - pointY) - radius[household];
          if (radius[household] > 0 && distance <= leastDistance) {
            leastDistance = distance;
            nearest = household;
          }
        }
      }
    }
    return nearest;
  };
}
