/**
 * A small stand-in for us-atlas's states file: a square near the middle
 * of each state the page tests use, as GeoJSON keyed by state FIPS code
 * (the id us-atlas uses). react-simple-maps draws GeoJSON and TopoJSON
 * alike, and geoAlbersUsa projects these squares as it does the real
 * boundaries.
 */

/**
 * A closed square ring around a point, in degrees, running clockwise as
 * d3-geo reads an outer ring (anticlockwise would be the rest of the globe).
 */
function square(lon: number, lat: number, half = 0.8): [number, number][][] {
  return [
    [
      [lon - half, lat - half],
      [lon - half, lat + half],
      [lon + half, lat + half],
      [lon + half, lat - half],
      [lon - half, lat - half],
    ],
  ];
}

function state(id: string, name: string, lon: number, lat: number, half?: number) {
  return {
    type: 'Feature',
    id,
    properties: { name },
    geometry: { type: 'Polygon', coordinates: square(lon, lat, half) },
  };
}

export const MOCK_STATES_GEOMETRY = {
  type: 'FeatureCollection',
  features: [
    state('06', 'California', -119.5, 37.2),
    state('11', 'District of Columbia', -77.03, 38.9, 0.05),
    state('13', 'Georgia', -83.4, 32.7),
    state('36', 'New York', -75.5, 42.9),
    state('48', 'Texas', -99.3, 31.4),
    state('49', 'Utah', -111.7, 39.3),
    // A territory, which the map leaves off.
    state('72', 'Puerto Rico', -66.5, 18.2, 0.3),
  ],
};
