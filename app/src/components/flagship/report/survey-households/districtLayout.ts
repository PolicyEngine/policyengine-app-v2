import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';
import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
} from '@/components/visualization/choropleth/types';
import { radiusShares } from './circleRadii';

/**
 * The hex map's cells, one for each congressional district, and where the
 * chart of households by district draws each circle inside them. Like
 * `swarmLayout`, it imports next to no code, so that a Web Worker can run it
 * without the rest of the app.
 */

/** A place on the map, in its own units from its top left corner. */
export type MapPlace = readonly [x: number, y: number];

/** The map's width in its own units, which its places and radii are in. */
const MAP_WIDTH = 1_000;
/** Kept clear around the cells, in the map's units. */
const MAP_MARGIN = 8;

/** One district's cell. Its outline has the map's ragged coasts, and may be of several islands. */
export interface DistrictCell {
  /** The district's number on the map. */
  district: number;
  /** Its state's two-letter code. */
  state: string;
  /** The corners of each closed ring of its outline. */
  rings: MapPlace[][];
}

export interface DistrictMap {
  width: number;
  height: number;
  cells: DistrictCell[];
}

/** Washington, DC is the one district that the dataset and the map number differently. */
const DC_IN_DATASET = 1100;
const DC_ON_MAP = 1198;

/**
 * A district's number on the map, from the survey datasets' number for it:
 * national and state datasets number districts alike.
 */
export const districtOnMap = (district: number): number =>
  district === DC_IN_DATASET ? DC_ON_MAP : district;

/** The rings of a feature's outline, in degrees. */
function outlineRings({ geometry }: GeoJSONFeature): MapPlace[][] {
  const { type, coordinates } = geometry as {
    type: string;
    coordinates: MapPlace[][] | MapPlace[][][];
  };
  return type === 'MultiPolygon'
    ? (coordinates as MapPlace[][][]).flat()
    : (coordinates as MapPlace[][]);
}

/** The map's cells, from the hex map's file: as wide as the map, in the file's own shape. */
export function districtCells({ features }: GeoJSONFeatureCollection): DistrictMap {
  const outlines = features.map(outlineRings);
  let [west, east, south, north] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [longitude, latitude] of outlines.flat(2) as MapPlace[]) {
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }
  const unitsPerDegree = (MAP_WIDTH - 2 * MAP_MARGIN) / (east - west);
  const onMap = ([longitude, latitude]: MapPlace): MapPlace => [
    MAP_MARGIN + (longitude - west) * unitsPerDegree,
    MAP_MARGIN + (north - latitude) * unitsPerDegree,
  ];
  return {
    width: MAP_WIDTH,
    height: 2 * MAP_MARGIN + (north - south) * unitsPerDegree,
    cells: features.map(({ properties }, index) => ({
      district: Number(properties?.GEOID),
      state: String(properties?.STATEAB),
      rings: outlines[index].map((ring) => ring.map(onMap)),
    })),
  };
}

/** The box around some places. */
function boxAround(places: readonly MapPlace[]) {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of places) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { left, right, top, bottom };
}

/** A state's two-letter code, and the middle of its cells, where it is written. */
export interface StateLabel {
  state: string;
  x: number;
  y: number;
}

/** Where each state's code goes: at the average of its cells' middles, since every cell is about as large. */
export function stateLabels(cells: readonly DistrictCell[]): StateLabel[] {
  const middlesByState = new Map<string, MapPlace[]>();
  for (const { state, rings } of cells) {
    const { left, right, top, bottom } = boxAround(rings.flat());
    const middles = middlesByState.get(state) ?? [];
    middles.push([(left + right) / 2, (top + bottom) / 2]);
    middlesByState.set(state, middles);
  }
  return Array.from(middlesByState, ([state, middles]) => ({
    state,
    x: middles.reduce((total, [x]) => total + x, 0) / middles.length,
    y: middles.reduce((total, [, y]) => total + y, 0) / middles.length,
  }));
}

export interface DistrictLayoutInput {
  cells: readonly DistrictCell[];
  /** Each household's district, by the survey datasets' number for it. */
  districts: ArrayLike<number>;
  /** Each household's size, which its circle's area is in proportion to. */
  sizes: ArrayLike<number>;
}

/** The share of the fullest cell that its circles cover at first, about as much as fits: each try shrinks them. */
const COVERED_SHARE = 0.65;
const SHRINK_PER_TRY = 0.96;
/** Enough tries for any outline: the circles are then a hundredth of their first size. */
const GREATEST_TRIES = 120;
/** How far apart the spiral's points are, in average radii: closer fits circles tighter, and takes longer. */
const SPIRAL_STEP = 0.5;
/** The angle between a sunflower's seeds, which spaces a spiral's points evenly. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** How finely the search for a cell's middle looks, in steps across the cell. */
const MIDDLE_SEARCH_STEPS = 16;

/** The edges of a cell's outline: from x, from y, to x, to y of one after another. */
function outlineEdges(rings: readonly MapPlace[][]): Float64Array {
  return Float64Array.from(
    rings.flatMap((ring) =>
      ring.flatMap((corner, index) => [...ring[(index || ring.length) - 1], ...corner])
    )
  );
}

/** How far inside an outline a place is; -1 for one outside it. */
function depthInside(edges: Float64Array, x: number, y: number): number {
  let inside = false;
  let leastSquare = Infinity;
  for (let edge = 0; edge < edges.length; edge += 4) {
    const fromX = edges[edge];
    const fromY = edges[edge + 1];
    const acrossX = edges[edge + 2] - fromX;
    const acrossY = edges[edge + 3] - fromY;
    // A place is inside if a line from it to the right crosses the outline an odd number of times.
    if (fromY > y !== edges[edge + 3] > y && x < fromX + (acrossX * (y - fromY)) / acrossY) {
      inside = !inside;
    }
    const squaredLength = acrossX * acrossX + acrossY * acrossY;
    const along =
      squaredLength > 0 ? ((x - fromX) * acrossX + (y - fromY) * acrossY) / squaredLength : 0;
    const nearest = along < 0 ? 0 : along > 1 ? 1 : along;
    const offX = fromX + nearest * acrossX - x;
    const offY = fromY + nearest * acrossY - y;
    leastSquare = Math.min(leastSquare, offX * offX + offY * offY);
  }
  return inside ? Math.sqrt(leastSquare) : -1;
}

/** An area's size by its outline, whose rings are apart from one another. */
function outlineArea(rings: readonly MapPlace[][]): number {
  return rings.reduce((total, ring) => {
    const twice = ring.reduce((sum, [x, y], index) => {
      const [lastX, lastY] = ring[(index || ring.length) - 1];
      return sum + lastX * y - x * lastY;
    }, 0);
    return total + Math.abs(twice) / 2;
  }, 0);
}

/** A cell with the households to place in it, the largest circle first. */
interface FilledCell {
  edges: Float64Array;
  /** The place deepest inside the outline, where the spiral starts. */
  middle: MapPlace;
  /** From the middle to the outline's farthest corner. */
  reach: number;
  households: number[];
  /** The area its circles need for each of its own, with an average radius of 1. */
  crowding: number;
}

function fillCell({ rings }: DistrictCell, households: number[], shares: Float64Array): FilledCell {
  const edges = outlineEdges(rings);
  const corners = rings.flat();
  const { left, right, top, bottom } = boxAround(corners);
  let middle: MapPlace = corners[0];
  let greatestDepth = -Infinity;
  for (let column = 1; column < MIDDLE_SEARCH_STEPS; column += 1) {
    for (let row = 1; row < MIDDLE_SEARCH_STEPS; row += 1) {
      const x = left + ((right - left) * column) / MIDDLE_SEARCH_STEPS;
      const y = top + ((bottom - top) * row) / MIDDLE_SEARCH_STEPS;
      const depth = depthInside(edges, x, y);
      if (depth > greatestDepth) {
        greatestDepth = depth;
        middle = [x, y];
      }
    }
  }
  const neededArea = households.reduce(
    (total, household) => total + Math.PI * shares[household] ** 2,
    0
  );
  return {
    edges,
    middle,
    reach: Math.max(...corners.map(([x, y]) => Math.hypot(x - middle[0], y - middle[1]))),
    households: households.sort((one, other) => shares[other] - shares[one]),
    crowding: neededArea / outlineArea(rings),
  };
}

/** A sunflower's spiral around 0, 0: its points are evenly spaced, each farther out than the last. */
class Spiral {
  readonly x: Float64Array;
  readonly y: Float64Array;

  constructor(
    private readonly step: number,
    reach: number
  ) {
    const count = this.pointsWithin(reach);
    this.x = new Float64Array(count);
    this.y = new Float64Array(count);
    for (let point = 0; point < count; point += 1) {
      const distance = step * Math.sqrt(point);
      this.x[point] = distance * Math.cos(point * GOLDEN_ANGLE);
      this.y[point] = distance * Math.sin(point * GOLDEN_ANGLE);
    }
  }

  /** How many of the spiral's points are less than `distance` from its start. */
  pointsWithin(distance: number): number {
    return distance > 0 ? Math.ceil((distance / this.step) ** 2) : 0;
  }

  /** How far a point is from the spiral's start. */
  distanceOf(point: number): number {
    return this.step * Math.sqrt(point);
  }
}

/**
 * Places a cell's circles, each at the spiral's first point where it is
 * inside the outline and clear of the circles before it. Answers false, with
 * some not placed, where one has no such point.
 */
function placeInCell(
  circles: HouseholdCircles,
  { edges, middle: [middleX, middleY], reach, households }: FilledCell,
  spiral: Spiral
): boolean {
  const pointCount = spiral.pointsWithin(reach);
  // The largest radius that fits at each point, as far as it is known. The outline is measured
  // only at a point that a circle would take, since most points are covered before that.
  const room = new Float64Array(pointCount).fill(Infinity);
  const outlineMeasured = new Uint8Array(pointCount);
  let point = 0;
  let lastRadius = Infinity;
  for (let place = 0; place < households.length; place += 1) {
    const household = households[place];
    const radius = circles.radius[household];
    if (radius < lastRadius) {
      // A smaller circle may fit nearer the middle, between the larger ones.
      point = 0;
      lastRadius = radius;
    }
    for (; point < pointCount; point += 1) {
      if (room[point] >= radius && !outlineMeasured[point]) {
        outlineMeasured[point] = 1;
        const depth = depthInside(edges, middleX + spiral.x[point], middleY + spiral.y[point]);
        room[point] = Math.min(room[point], depth);
      }
      if (room[point] >= radius) {
        break;
      }
    }
    if (point === pointCount) {
      return false;
    }
    const x = spiral.x[point];
    const y = spiral.y[point];
    circles.x[household] = middleX + x;
    circles.y[household] = middleY + y;

    // No later circle is larger than the next one, so only points this near lose room to this one.
    const nextRadius = place + 1 < households.length ? circles.radius[households[place + 1]] : 0;
    const near = radius + nextRadius;
    const distance = spiral.distanceOf(point);
    const afterLast = Math.min(pointCount, spiral.pointsWithin(distance + near) + 1);
    const first = Math.max(0, spiral.pointsWithin(distance - near) - 1);
    for (let other = first; other < afterLast; other += 1) {
      const offX = spiral.x[other] - x;
      const offY = spiral.y[other] - y;
      const square = offX * offX + offY * offY;
      if (square < near * near) {
        room[other] = Math.min(room[other], Math.sqrt(square) - radius);
      }
    }
  }
  return true;
}

/**
 * Places every household's circle inside its own district's cell, in the
 * map's units: on a spiral from the cell's middle, the largest first, and
 * clear of one another. One scale sizes the circles of every cell: about the
 * largest at which the fullest cell holds its own. A household with no cell has no circle: its radius is 0,
 * and its place is nowhere.
 */
export function layoutDistricts({
  cells,
  districts,
  sizes,
}: DistrictLayoutInput): HouseholdCircles {
  const count = districts.length;
  const circles: HouseholdCircles = {
    x: new Float32Array(count).fill(-Infinity),
    y: new Float32Array(count).fill(-Infinity),
    radius: new Float32Array(count),
  };
  const householdsByDistrict = new Map<number, number[]>(
    cells.map(({ district }) => [district, []])
  );
  for (let household = 0; household < count; household += 1) {
    householdsByDistrict.get(districtOnMap(districts[household]))?.push(household);
  }
  const shares = radiusShares(sizes);
  const filledCells = cells
    .map((cell) => ({ cell, households: householdsByDistrict.get(cell.district)! }))
    .filter(({ households }) => households.length > 0)
    .map(({ cell, households }) => fillCell(cell, households, shares))
    // The fullest cells first: a scale too large for one is found out soonest.
    .sort((one, other) => other.crowding - one.crowding);
  if (filledCells.length === 0) {
    return circles;
  }

  const greatestReach = Math.max(...filledCells.map(({ reach }) => reach));
  let averageRadius = Math.sqrt(COVERED_SHARE / filledCells[0].crowding);
  for (let tries = 0; tries < GREATEST_TRIES; tries += 1) {
    for (const { households } of filledCells) {
      for (const household of households) {
        circles.radius[household] = shares[household] * averageRadius;
      }
    }
    const spiral = new Spiral(averageRadius * SPIRAL_STEP, greatestReach);
    if (filledCells.every((cell) => placeInCell(circles, cell, spiral))) {
      break;
    }
    averageRadius *= SHRINK_PER_TRY;
  }
  return circles;
}
