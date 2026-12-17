import * as fs from 'fs';
import * as path from 'path';
import { expect, test } from 'vitest';
import { STATE_NAMES } from '@/api/billFeed';
import { US_STATES_TOPOJSON_PATH } from '@/components/flagship/trackedBills/SessionMap';
import { STATE_ABBREV_TO_FIPS } from '@/components/visualization/choropleth/utils';

const publicDirectory = path.resolve(__dirname, '../../../../public');

function readTopology() {
  const text = fs.readFileSync(path.join(publicDirectory, US_STATES_TOPOJSON_PATH), 'utf8');
  return JSON.parse(text) as {
    type: string;
    objects: Record<string, { geometries: Array<{ id: string }> }>;
  };
}

test('the session map’s boundary file is a topology whose first object is the states', () => {
  // react-simple-maps draws a topology's first object.
  const topology = readTopology();
  expect(topology.type).toBe('Topology');
  expect(Object.keys(topology.objects)[0]).toBe('states');
});

test('the session map’s boundary file has every state and DC, by FIPS code', () => {
  const ids = new Set(readTopology().objects.states.geometries.map((geometry) => geometry.id));
  const missing = Object.keys(STATE_NAMES).filter(
    (code) => !ids.has(STATE_ABBREV_TO_FIPS[code.toLowerCase()])
  );
  expect(missing).toEqual([]);
});
