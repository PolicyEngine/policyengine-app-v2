import { beforeAll, describe, expect, test } from 'vitest';
import {
  districtCells,
  districtOnMap,
  layoutDistricts,
  stateLabels,
  type DistrictCell,
} from '@/components/flagship/report/survey-households/districtLayout';
import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';
import {
  DC_IN_DATASET,
  DC_ON_MAP,
  depthInCell,
  DISTRICT_COUNT,
  DISTRICTS,
  hexMapFile,
} from '@/tests/fixtures/components/flagship/report/survey-households/districtMapMocks';
import {
  NATIONAL_HOUSEHOLD_COUNT,
  nationalSurveyHouseholds,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

const MAP = districtCells(hexMapFile());
const CELL_BY_DISTRICT = new Map(MAP.cells.map((cell) => [cell.district, cell]));

/** Circles are kept as 32-bit numbers, which round a place on the map by less than this. */
const ROUNDING = 1e-3;

/** The households of each district's cell. */
function householdsByCell(districts: number[]): Map<DistrictCell, number[]> {
  const households = new Map<DistrictCell, number[]>();
  districts.forEach((district, household) => {
    const cell = CELL_BY_DISTRICT.get(districtOnMap(district))!;
    households.set(cell, [...(households.get(cell) ?? []), household]);
  });
  return households;
}

describe('districtCells', () => {
  test('given the hex map then it has a cell for each of the 436 districts, inside the map', () => {
    expect(CELL_BY_DISTRICT.size).toBe(DISTRICT_COUNT);
    for (const [x, y] of MAP.cells.flatMap((cell) => cell.rings.flat())) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(MAP.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(MAP.height);
    }
  });

  test('given every district code in the national dataset’s sample then each has a cell of its own', () => {
    // Given
    const codes = new Set(nationalSurveyHouseholds().congressional_district_geoid);
    expect(codes.size).toBe(DISTRICT_COUNT);

    // Then
    const cells = new Set([...codes].map((code) => CELL_BY_DISTRICT.get(districtOnMap(code))));
    expect(cells).not.toContain(undefined);
    expect(cells.size).toBe(DISTRICT_COUNT);
  });

  test('given Washington, DC’s code in the dataset then its cell is the hex map’s DC', () => {
    expect(CELL_BY_DISTRICT.has(DC_IN_DATASET)).toBe(false);
    expect(CELL_BY_DISTRICT.get(districtOnMap(DC_IN_DATASET))).toMatchObject({
      district: DC_ON_MAP,
      state: 'DC',
    });
  });

  test('given a state with one district then its cell is found by the dataset’s number for it', () => {
    expect(CELL_BY_DISTRICT.get(districtOnMap(DISTRICTS.alaska))?.state).toBe('AK');
    expect(CELL_BY_DISTRICT.get(districtOnMap(DISTRICTS.vermont))?.state).toBe('VT');
    expect(CELL_BY_DISTRICT.get(districtOnMap(DISTRICTS.wyoming))?.state).toBe('WY');
  });
});

describe('stateLabels', () => {
  test('given the hex map then each state and DC has one label, among its own cells', () => {
    // When
    const labels = stateLabels(MAP.cells);

    // Then
    expect(labels).toHaveLength(51);
    for (const { state, x, y } of labels) {
      const corners = MAP.cells
        .filter((cell) => cell.state === state)
        .flatMap((cell) => cell.rings.flat());
      expect(x).toBeGreaterThan(Math.min(...corners.map(([cornerX]) => cornerX)));
      expect(x).toBeLessThan(Math.max(...corners.map(([cornerX]) => cornerX)));
      expect(y).toBeGreaterThan(Math.min(...corners.map(([, cornerY]) => cornerY)));
      expect(y).toBeLessThan(Math.max(...corners.map(([, cornerY]) => cornerY)));
    }
  });
});

describe('layoutDistricts', { timeout: 30_000 }, () => {
  const households = nationalSurveyHouseholds();
  const districts = households.congressional_district_geoid;
  const weights = households.household_weight;
  const cells = householdsByCell(districts);

  describe.each([
    ['households represented', weights],
    ['all the same', weights.map(() => 1)],
  ])('given the national dataset, with circles sized by %s', (_, sizes) => {
    let circles: HouseholdCircles;
    beforeAll(() => {
      circles = layoutDistricts({ cells: MAP.cells, districts, sizes });
    });

    test('then each of the 57,240 circles lies inside its own district’s outline', () => {
      expect(circles.radius).toHaveLength(NATIONAL_HOUSEHOLD_COUNT);
      let insideCount = 0;
      for (const [cell, members] of cells) {
        for (const household of members) {
          const depth = depthInCell(cell, circles.x[household], circles.y[household]);
          if (circles.radius[household] > 0 && depth >= circles.radius[household] - ROUNDING) {
            insideCount += 1;
          }
        }
      }
      expect(insideCount).toBe(NATIONAL_HOUSEHOLD_COUNT);
    });

    test('then no two circles overlap', () => {
      let overlaps = 0;
      for (const members of cells.values()) {
        members.forEach((one, place) => {
          for (const other of members.slice(place + 1)) {
            const distance = Math.hypot(
              circles.x[one] - circles.x[other],
              circles.y[one] - circles.y[other]
            );
            if (distance < circles.radius[one] + circles.radius[other] - ROUNDING) {
              overlaps += 1;
            }
          }
        });
      }
      expect(overlaps).toBe(0);
    });
  });

  test('given households of different weights then one scale sizes every district’s circles', () => {
    // Given
    const largest = (district: number) =>
      districts.reduce(
        (best, code, household) =>
          code === district && (best < 0 || weights[household] > weights[best]) ? household : best,
        -1
      );
    const chosen = [DISTRICTS.california12, DISTRICTS.newYork3, DISTRICTS.texas7].map(largest);

    // When
    const { radius } = layoutDistricts({ cells: MAP.cells, districts, sizes: weights });

    // Then
    const areaPerHousehold = chosen.map((household) => radius[household] ** 2 / weights[household]);
    expect(areaPerHousehold[1] / areaPerHousehold[0]).toBeCloseTo(1, 4);
    expect(areaPerHousehold[2] / areaPerHousehold[0]).toBeCloseTo(1, 4);
  });

  test('given a district’s households then the largest is in the middle and smaller ones around it', () => {
    // Given
    const sizes = [1, 9, 4, 1, 1];

    // When
    const { x, y } = layoutDistricts({
      cells: MAP.cells,
      districts: sizes.map(() => DISTRICTS.california12),
      sizes,
    });

    // Then
    const fromLargest = sizes.map((_, household) =>
      Math.hypot(x[household] - x[1], y[household] - y[1])
    );
    expect(Math.min(...[0, 3, 4].map((household) => fromLargest[household]))).toBeGreaterThan(0);
    const cell = CELL_BY_DISTRICT.get(DISTRICTS.california12)!;
    const depths = sizes.map((_, household) => depthInCell(cell, x[household], y[household]));
    expect(Math.max(...depths)).toBe(depths[1]);
  });

  test('given a district as full as the national dataset’s fullest, Delaware with 1,068 households, then its circles still lie inside its outline', () => {
    // Given
    const count = 1_068;
    const districts = Array.from({ length: count }, () => DISTRICTS.delaware);
    const sizes = Array.from({ length: count }, (_, household) => 10_000 / (household + 1));

    // When
    const { x, y, radius } = layoutDistricts({ cells: MAP.cells, districts, sizes });

    // Then
    const delaware = CELL_BY_DISTRICT.get(DISTRICTS.delaware)!;
    const outside = districts.filter(
      (_, household) =>
        depthInCell(delaware, x[household], y[household]) < radius[household] - ROUNDING
    );
    expect(outside).toHaveLength(0);
  });

  test('given a household with no district then it has no circle, and the others still have theirs', () => {
    // When
    const { x, y, radius } = layoutDistricts({
      cells: MAP.cells,
      districts: [DISTRICTS.vermont, 0],
      sizes: [1, 1],
    });

    // Then
    const vermont = CELL_BY_DISTRICT.get(DISTRICTS.vermont)!;
    expect(depthInCell(vermont, x[0], y[0])).toBeGreaterThan(0);
    expect(radius[0]).toBeGreaterThan(0);
    expect(radius[1]).toBe(0);
    expect(Number.isFinite(x[1]) || Number.isFinite(y[1])).toBe(false);
  });

  test('given a cell of several islands with more households than its middle one holds then the others hold the rest', () => {
    // Given
    const hawaii = CELL_BY_DISTRICT.get(DISTRICTS.hawaii1)!;
    const count = 100;

    // When
    const { x, y } = layoutDistricts({
      cells: MAP.cells,
      districts: Array.from({ length: count }, () => DISTRICTS.hawaii1),
      sizes: Array.from({ length: count }, () => 1),
    });

    // Then
    const islands = hawaii.rings.map(
      (ring) =>
        Array.from(x).filter(
          (_, household) =>
            depthInCell({ ...hawaii, rings: [ring] }, x[household], y[household]) > 0
        ).length
    );
    expect(islands.filter((held) => held > 0).length).toBeGreaterThan(1);
    expect(islands.reduce((total, held) => total + held, 0)).toBe(count);
  });

  test('given no households then there are no circles', () => {
    expect(layoutDistricts({ cells: MAP.cells, districts: [], sizes: [] }).radius).toHaveLength(0);
  });
});
