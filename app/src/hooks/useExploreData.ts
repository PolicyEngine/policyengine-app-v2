import { useQuery } from '@tanstack/react-query';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { fetchBaselineFile } from '@/libs/flagship/explore/baselineData';

/** The state shapes, merged from districts by `scripts/build-us-map-topology.mjs`. */
export const US_STATES_TOPOLOGY_URL = '/data/geojson/us_states.topo.json';

/** The district shapes, from the same script, so their edges meet the states'. */
export const US_DISTRICTS_TOPOLOGY_URL = '/data/geojson/us_districts.topo.json';

/** A state's shape; `id` is its two-letter code ("OH"). */
export type MapShape = Feature<Geometry, { id: string }>;

/** A district's shape; `id` is "OH-09" and `state` is "OH". */
export type DistrictShape = Feature<Geometry, { id: string; state: string }>;

async function fetchShapes<Shape extends MapShape>(url: string, object: string): Promise<Shape[]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`The map could not be loaded (${response.status}).`);
  }
  const topology = (await response.json()) as Topology;
  const shapes = feature(topology, topology.objects[object]) as FeatureCollection<
    Geometry,
    Shape['properties']
  >;
  return shapes.features as Shape[];
}

/**
 * Everything the Explore page draws: the current-law figures, the state
 * shapes and the district shapes. All are static files, cached for the
 * session; none starts a simulation. The page does not wait for the
 * districts: the map shows them when they come.
 */
export function useExploreData(countryId: string, year: number) {
  const baseline = useQuery({
    queryKey: ['explore-baseline', countryId, year],
    queryFn: () => fetchBaselineFile(countryId, year),
    staleTime: Infinity,
  });
  const states = useQuery({
    queryKey: ['explore-shapes', US_STATES_TOPOLOGY_URL],
    queryFn: () => fetchShapes<MapShape>(US_STATES_TOPOLOGY_URL, 'states'),
    staleTime: Infinity,
  });
  const districts = useQuery({
    queryKey: ['explore-shapes', US_DISTRICTS_TOPOLOGY_URL],
    queryFn: () => fetchShapes<DistrictShape>(US_DISTRICTS_TOPOLOGY_URL, 'districts'),
    staleTime: Infinity,
  });
  return { baseline, states, districts };
}
