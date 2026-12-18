export interface HexagonCentre {
  x: number;
  y: number;
}

/** A hexagon polygon's vertices, in drawing order. */
function hexagonVertices(polygon: Element): [number, number][] {
  return (polygon.getAttribute('points') ?? '')
    .trim()
    .split(' ')
    .map((pair) => pair.split(',').map(Number) as [number, number]);
}

/**
 * Whether a hexagon is pointy-topped, as on the tiled grid: its top and
 * bottom vertices share an x. A flat-topped one's left and right share a y.
 */
export function isPointyTopped(polygon: Element): boolean {
  const vertices = hexagonVertices(polygon);
  return Math.abs(vertices[1][0] - vertices[4][0]) < 1e-6;
}

/** The ONS codes of the hexagons a hex map hatches as withheld, in drawing order. */
export function hatchedAreaCodes(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[data-missing-area-id]')].map(
    (hexagon) => hexagon.getAttribute('data-missing-area-id')!
  );
}

/** The hexagons a hex map draws as having no data. */
export function noDataHexagons(container: HTMLElement): Element[] {
  return [...container.querySelectorAll('[data-no-data-area-id]')];
}

/** A no-data hexagon, by its ONS code. */
export function noDataHexagon(container: HTMLElement, code: string): Element | null {
  return container.querySelector(`[data-no-data-area-id="${code}"]`);
}

/**
 * The wording of a note saying a UK hex map leaves areas out. The maps show
 * no such note, so no text on them matches.
 */
export const HEX_MAP_OMISSION_NOTE_PATTERN = /not on the hex map|has no position for/i;
