import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { DistrictCell } from '@/components/flagship/report/survey-households/districtLayout';
import type { GeoJSONFeatureCollection } from '@/components/visualization/choropleth/types';

/** Where the app serves the hex map from. */
export const HEX_MAP_PATH = '/data/geojson/congressional_districts_hex.geojson';

/** The hex map the app serves: one cell for each congressional district, and one for Washington, DC. */
export const hexMapFile = (): GeoJSONFeatureCollection =>
  JSON.parse(
    readFileSync(resolve(import.meta.dirname, `../../../../../../../public${HEX_MAP_PATH}`), 'utf8')
  );

export const DISTRICT_COUNT = 436;

/** States the tests name, by the two-letter codes the hex map writes. */
export const STATE_CODES = {
  california: 'CA',
  dc: 'DC',
  montana: 'MT',
  wyoming: 'WY',
} as const;

/**
 * One state's cells of the hex map, as a file of their own: the features
 * whose `STATEAB` is its two-letter code. A rule apart from the app's own,
 * which it checks.
 */
export function stateHexMapFile(state: string): GeoJSONFeatureCollection {
  const file = hexMapFile();
  return {
    ...file,
    features: file.features.filter(({ properties }) => properties?.STATEAB === state),
  };
}

/** Every state's two-letter code on the hex map, DC's included. */
export const hexMapStates = (): string[] =>
  Array.from(new Set(hexMapFile().features.map(({ properties }) => String(properties?.STATEAB))));

/** Washington, DC's number in the national dataset, and in the hex map. */
export const DC_IN_DATASET = 1100;
export const DC_ON_MAP = 1198;

/** Districts the tests name, by their number. */
export const DISTRICTS = {
  alaska: 200,
  california12: 612,
  delaware: 1000,
  hawaii1: 1501,
  newYork3: 3603,
  texas7: 4807,
  vermont: 5000,
  wyoming: 5600,
  montana1: 3001,
  montana2: 3002,
} as const;

/** The straight edges of a cell's outline, as pairs of corners. */
function outlineEdges({ rings }: DistrictCell) {
  return rings.flatMap((ring) =>
    ring.map((corner, index) => [corner, ring[(index + 1) % ring.length]] as const)
  );
}

/**
 * How far inside a cell's outline a point is, in the map's units: negative
 * outside it. Written apart from the layout's own measure, which it checks:
 * the angle the outline turns about the point tells inside from outside.
 */
export function depthInCell(cell: DistrictCell, x: number, y: number): number {
  let turned = 0;
  let nearestEdge = Infinity;
  for (const [[startX, startY], [endX, endY]] of outlineEdges(cell)) {
    const [fromX, fromY, toX, toY] = [startX - x, startY - y, endX - x, endY - y];
    turned += Math.atan2(fromX * toY - toX * fromY, fromX * toX + fromY * toY);
    const length = Math.hypot(endX - startX, endY - startY);
    const along = length ? -(fromX * (endX - startX) + fromY * (endY - startY)) / length ** 2 : 0;
    const nearest = Math.min(Math.max(along, 0), 1);
    nearestEdge = Math.min(
      nearestEdge,
      Math.hypot(fromX + nearest * (endX - startX), fromY + nearest * (endY - startY))
    );
  }
  return Math.abs(turned) > Math.PI ? nearestEdge : -nearestEdge;
}
