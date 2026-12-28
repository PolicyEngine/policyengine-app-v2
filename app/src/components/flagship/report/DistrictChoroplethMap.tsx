/**
 * Congressional district choropleth for the flagship report, with a fixed
 * height, zoom buttons, reset, and trackpad pinch (Ctrl+wheel) support.
 */

import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ComposableMap,
  Geographies,
  Geography,
  useMapContext,
  ZoomableGroup,
} from 'react-simple-maps';
import { ChartWatermark } from '@/components/charts';
import { Button, Spinner, Stack, Text } from '@/components/ui';
import type {
  GeoJSONFeatureCollection,
  MapVisualizationType,
  USDistrictChoroplethMapProps,
} from '@/components/visualization/choropleth/types';
import {
  calculateColorRange,
  createDataLookupMap,
  getDistrictColor,
  mergeConfig,
  STATE_ABBREV_TO_FIPS,
} from '@/components/visualization/choropleth/utils';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';

/** GeoJSON cache to avoid re-fetching (keyed by path) */
const geoJSONCache: Record<string, GeoJSONFeatureCollection> = {};

/** GeoJSON paths for each visualization type */
const GEOJSON_PATHS: Record<MapVisualizationType, string> = {
  geographic: '/data/geojson/congressional_districts.geojson',
  hex: '/data/geojson/congressional_districts_hex.geojson',
};

/** The map's name for screen readers; the lists next to it give the districts' values. */
const MAP_LABEL =
  'Congressional district map, colored by the change. The lists of districts give the values.';

/** Default fill for districts without data */
const NO_DATA_FILL = colors.gray[300];

/** Stroke color for district borders */
const BORDER_COLOR = colors.white;

/** Stroke width for district borders */
const BORDER_WIDTH = 0.5;

/** Outline for the selected district, in screen pixels at any zoom */
const SELECTED_BORDER_COLOR = colors.gray[900];
const SELECTED_BORDER_WIDTH = 1.5;

/** Color bar dimensions */
const COLOR_BAR_WIDTH = 16;
const COLOR_BAR_HEIGHT_FRACTION = 0.6;

/**
 * Custom hook for loading and caching GeoJSON data
 */
function useGeoJSONLoader(geoDataPath: string) {
  const cached = geoJSONCache[geoDataPath];
  const [geoJSON, setGeoJSON] = useState<GeoJSONFeatureCollection | null>(cached || null);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cachedData = geoJSONCache[geoDataPath];
    if (cachedData) {
      setGeoJSON(cachedData);
      setLoading(false);
      return;
    }

    const loadGeoData = async () => {
      try {
        setLoading(true);
        const response = await fetch(geoDataPath);
        if (!response.ok) {
          throw new Error(`Failed to load geo data: ${response.status}`);
        }
        const geoJSONData: GeoJSONFeatureCollection = await response.json();

        geoJSONCache[geoDataPath] = geoJSONData;
        setGeoJSON(geoJSONData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load map data');
      } finally {
        setLoading(false);
      }
    };

    loadGeoData();
  }, [geoDataPath]);

  return { geoJSON, loading, error };
}

/**
 * Compute center and zoom for a focused state.
 */
function useFocusStateView(
  geoJSON: GeoJSONFeatureCollection | null,
  focusState: string | undefined
): { center: [number, number]; zoom: number } | null {
  return useMemo(() => {
    if (!focusState || !geoJSON) {
      return null;
    }

    const statePrefix = `${focusState.toUpperCase()}-`;
    const fips = STATE_ABBREV_TO_FIPS[focusState.toLowerCase()];

    const stateFeatures = geoJSON.features.filter((f) => {
      const districtId = f.properties?.DISTRICT_ID as string | undefined;
      const stateFp = f.properties?.STATEFP as string | undefined;
      return (districtId && districtId.startsWith(statePrefix)) || (fips && stateFp === fips);
    });

    if (stateFeatures.length === 0) {
      return null;
    }

    let minLng = Infinity,
      maxLng = -Infinity,
      minLat = Infinity,
      maxLat = -Infinity;

    for (const feature of stateFeatures) {
      const geom = feature.geometry as {
        type: string;
        coordinates: number[][][] | number[][][][];
      };
      if (!geom || !geom.coordinates) {
        continue;
      }

      const rings =
        geom.type === 'Polygon'
          ? (geom.coordinates as number[][][])
          : geom.type === 'MultiPolygon'
            ? (geom.coordinates as number[][][][]).flat()
            : [];

      for (const ring of rings) {
        for (const coord of ring) {
          const [lng, lat] = coord;
          if (lng < minLng) {
            minLng = lng;
          }
          if (lng > maxLng) {
            maxLng = lng;
          }
          if (lat < minLat) {
            minLat = lat;
          }
          if (lat > maxLat) {
            maxLat = lat;
          }
        }
      }
    }

    if (!isFinite(minLng)) {
      return null;
    }

    const centerLng = (minLng + maxLng) / 2;
    const centerLat = (minLat + maxLat) / 2;
    const spanLng = maxLng - minLng;
    const spanLat = maxLat - minLat;
    const maxSpan = Math.max(spanLng, spanLat);

    const zoom = Math.min(Math.max(50 / (maxSpan || 1), 1), 20);

    return { center: [centerLng, centerLat], zoom };
  }, [geoJSON, focusState]);
}

interface TooltipState {
  x: number;
  y: number;
  label: string;
  value: string;
}

function ColorBar({
  scaleColors,
  height,
  min,
  max,
  formatValue,
  gradientId,
}: {
  scaleColors: string[];
  height: number;
  min: number;
  max: number;
  formatValue: (v: number) => string;
  gradientId: string;
}) {
  const barHeight = Math.round(height * COLOR_BAR_HEIGHT_FRACTION);
  const barY = Math.round((height - barHeight) / 2);

  return (
    <svg
      width={60}
      height={height}
      style={{ flexShrink: 0 }}
      role="img"
      aria-label="Color scale legend"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
          {scaleColors.map((color, i) => (
            <stop key={i} offset={`${(i / (scaleColors.length - 1)) * 100}%`} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <rect
        x={4}
        y={barY}
        width={COLOR_BAR_WIDTH}
        height={barHeight}
        fill={`url(#${gradientId})`}
        rx={2}
      />
      <text x={24} y={barY + 4} fontSize={10} fill={colors.gray[600]} dominantBaseline="hanging">
        {formatValue(max)}
      </text>
      <text x={24} y={barY + barHeight - 4} fontSize={10} fill={colors.gray[600]}>
        {formatValue(min)}
      </text>
    </svg>
  );
}

function useGeoJSONFitProjection(
  geoJSON: GeoJSONFeatureCollection | null,
  enabled: boolean,
  svgWidth: number,
  svgHeight: number
): { center: [number, number]; scale: number } | null {
  return useMemo(() => {
    if (!enabled || !geoJSON) {
      return null;
    }

    let minLng = Infinity,
      maxLng = -Infinity,
      minLat = Infinity,
      maxLat = -Infinity;

    for (const feature of geoJSON.features) {
      const geom = feature.geometry as {
        type: string;
        coordinates: number[][][] | number[][][][];
      };
      if (!geom?.coordinates) {
        continue;
      }

      const rings =
        geom.type === 'Polygon'
          ? (geom.coordinates as number[][][])
          : geom.type === 'MultiPolygon'
            ? (geom.coordinates as number[][][][]).flat()
            : [];

      for (const ring of rings) {
        for (const [lng, lat] of ring) {
          if (lng < minLng) {
            minLng = lng;
          }
          if (lng > maxLng) {
            maxLng = lng;
          }
          if (lat < minLat) {
            minLat = lat;
          }
          if (lat > maxLat) {
            maxLat = lat;
          }
        }
      }
    }

    if (!isFinite(minLng)) {
      return null;
    }

    const center: [number, number] = [(minLng + maxLng) / 2, (minLat + maxLat) / 2];
    const lonSpan = maxLng - minLng;
    const latSpan = maxLat - minLat;

    const padding = 0.85;
    const scaleForWidth = (svgWidth * padding) / ((lonSpan * Math.PI) / 180);
    const scaleForHeight = (svgHeight * padding) / ((latSpan * Math.PI) / 180);
    const scale = Math.min(scaleForWidth, scaleForHeight);

    return { center, scale };
  }, [enabled, geoJSON, svgWidth, svgHeight]);
}

/** The part of a picture that its map may fill. */
const PICTURE_FILL = 0.92;

/** The shapes of a picture's map, as large as all of them fit: nobody can move or zoom a picture. */
function FittedShapes({
  geoJSON,
  children,
}: {
  geoJSON: GeoJSONFeatureCollection;
  children: ReactNode;
}) {
  const { path, width, height } = useMapContext();
  const transform = useMemo(() => {
    const [[left, top], [right, bottom]] = path.bounds(
      geoJSON as unknown as Parameters<typeof path.bounds>[0]
    );
    const scale = PICTURE_FILL * Math.min(width / (right - left), height / (bottom - top));
    return Number.isFinite(scale)
      ? `translate(${(width - scale * (left + right)) / 2} ${(height - scale * (top + bottom)) / 2}) scale(${scale})`
      : undefined;
  }, [geoJSON, path, width, height]);
  return <g transform={transform}>{children}</g>;
}

const SVG_WIDTH = 800;

const DEFAULT_US_CENTER: [number, number] = [-96, 38.5];

export interface DistrictChoroplethMapProps extends USDistrictChoroplethMapProps {
  /** The district to outline, e.g. the one whose details show. */
  selectedDistrict?: string | null;
  /** Called with a district's ID when it is clicked; districts with no data are not clickable. */
  onDistrictClick?: (districtId: string) => void;
}

export function DistrictChoroplethMap({
  data,
  config = {},
  geoDataPath,
  focusState,
  visualizationType = 'geographic',
  exportRef,
  errorStates,
  selectedDistrict,
  onDistrictClick,
}: DistrictChoroplethMapProps) {
  const { look } = useContext(ReportLookContext);
  const uniqueId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const isHexMap = visualizationType === 'hex';

  const mergedRef = useCallback(
    (node: HTMLDivElement | null) => {
      (containerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      if (typeof exportRef === 'function') {
        exportRef(node);
      } else if (exportRef) {
        (exportRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    },
    [exportRef]
  );

  const effectiveGeoDataPath = geoDataPath ?? GEOJSON_PATHS[visualizationType];

  const { geoJSON, loading, error } = useGeoJSONLoader(effectiveGeoDataPath);

  const fullConfig = useMemo(() => mergeConfig(config), [config]);

  const dataMap = useMemo(() => createDataLookupMap(data), [data]);

  const colorRange = useMemo(
    () => calculateColorRange(data, fullConfig.colorScale.symmetric ?? true),
    [data, fullConfig.colorScale.symmetric]
  );

  const hexFit = useGeoJSONFitProjection(geoJSON, isHexMap, SVG_WIDTH, fullConfig.height);

  // Build error state set for efficient lookup
  const errorStateSet = useMemo(
    () => new Set(errorStates?.map((s) => s.toUpperCase()) ?? []),
    [errorStates]
  );

  const focusView = useFocusStateView(geoJSON, focusState);
  const initialView = useMemo(
    () => ({
      center: focusView?.center ?? (isHexMap && hexFit ? hexFit.center : DEFAULT_US_CENTER),
      zoom: focusView?.zoom ?? 1,
    }),
    [focusView, isHexMap, hexFit]
  );
  const [view, setView] = useState(initialView);
  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  const filteredGeoJSON = useMemo(() => {
    if (!geoJSON || !focusState) {
      return geoJSON;
    }

    const statePrefix = `${focusState.toUpperCase()}-`;
    const fips = STATE_ABBREV_TO_FIPS[focusState.toLowerCase()];

    const filtered = geoJSON.features.filter((f) => {
      const districtId = f.properties?.DISTRICT_ID as string | undefined;
      const stateFp = f.properties?.STATEFP as string | undefined;
      return (districtId && districtId.startsWith(statePrefix)) || (fips && stateFp === fips);
    });

    return { ...geoJSON, features: filtered };
  }, [geoJSON, focusState]);

  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const handleMouseEnter = useCallback(
    (event: React.MouseEvent, districtId: string) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }

      // Check if district belongs to an error state
      const stateAbbr = districtId.split('-')[0]?.toUpperCase();
      if (stateAbbr && errorStateSet.has(stateAbbr)) {
        setTooltip({
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
          label: districtId,
          value: 'Error loading data',
        });
        return;
      }

      const dataPoint = dataMap.get(districtId);
      if (!dataPoint) {
        return;
      }

      setTooltip({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        label: dataPoint.label,
        value: fullConfig.formatValue(dataPoint.value),
      });
    },
    [dataMap, fullConfig, errorStateSet]
  );

  const handleMouseMove = useCallback(
    (event: React.MouseEvent) => {
      if (!tooltip) {
        return;
      }
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      setTooltip((prev) =>
        prev
          ? {
              ...prev,
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
            }
          : null
      );
    },
    [tooltip]
  );

  const handleMouseLeave = useCallback(() => {
    setTooltip(null);
  }, []);

  // Loading state
  if (loading) {
    return (
      <div
        className="tw:flex tw:items-center tw:justify-center"
        style={{ height: fullConfig.height }}
      >
        <Stack align="center" gap="sm">
          <Spinner size="lg" />
          <Text size="sm" style={{ color: colors.text.secondary }}>
            Loading map data...
          </Text>
        </Stack>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div
        className="tw:flex tw:items-center tw:justify-center"
        style={{ height: fullConfig.height }}
      >
        <Text role="alert" style={{ color: colors.error }}>
          {error}
        </Text>
      </div>
    );
  }

  // No data state
  if (!data.length) {
    return (
      <div
        className="tw:flex tw:items-center tw:justify-center"
        style={{ height: fullConfig.height }}
      >
        <Text style={{ color: colors.text.secondary }}>No district data available</Text>
      </div>
    );
  }

  const geoSource = filteredGeoJSON ?? geoJSON;
  const gradientId = `choropleth-gradient-${uniqueId.replace(/:/g, '')}`;
  const shapes = geoSource && (
    <Geographies geography={geoSource as unknown as Record<string, unknown>}>
      {({ geographies }) =>
        // The selected district draws last, so no neighbor covers its outline.
        [...geographies]
          .sort(
            (a, b) =>
              Number(a.properties?.DISTRICT_ID === selectedDistrict) -
              Number(b.properties?.DISTRICT_ID === selectedDistrict)
          )
          .map((geo) => {
            const districtId = geo.properties?.DISTRICT_ID as string | undefined;
            const stateAbbr = districtId?.split('-')[0]?.toUpperCase();
            const isErrorState = stateAbbr ? errorStateSet.has(stateAbbr) : false;
            const dataPoint = districtId ? dataMap.get(districtId) : undefined;
            const isSelected = !!districtId && districtId === selectedDistrict;
            const isClickable = !!onDistrictClick && !!dataPoint && !isErrorState;

            const fillColor = isErrorState
              ? 'rgba(220, 53, 69, 0.5)'
              : dataPoint
                ? getDistrictColor(dataPoint.value, colorRange, fullConfig.colorScale.colors)
                : NO_DATA_FILL;

            return (
              <Geography
                key={geo.rsmKey ?? districtId ?? geo.id}
                geography={geo}
                // react-simple-maps makes every shape a tab stop; the lists beside
                // the map open a district's details from the keyboard instead.
                tabIndex={-1}
                fill={fillColor}
                stroke={isSelected ? SELECTED_BORDER_COLOR : BORDER_COLOR}
                strokeWidth={isSelected ? SELECTED_BORDER_WIDTH : BORDER_WIDTH}
                // The map scales its shapes to zoom; the outline keeps its width.
                vectorEffect={isSelected ? 'non-scaling-stroke' : undefined}
                style={{
                  default: { outline: 'none' },
                  hover: {
                    outline: 'none',
                    opacity: 0.85,
                    cursor: isClickable ? 'pointer' : undefined,
                  },
                  pressed: { outline: 'none' },
                }}
                onClick={isClickable && districtId ? () => onDistrictClick(districtId) : undefined}
                data-selected={isSelected || undefined}
                onMouseEnter={(event) => {
                  if (districtId) {
                    handleMouseEnter(event, districtId);
                  }
                }}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
                data-testid={districtId ? `district-${districtId}` : undefined}
              />
            );
          })
      }
    </Geographies>
  );

  return (
    <div
      ref={mergedRef}
      className="tw:flex tw:items-stretch"
      style={{
        height: fullConfig.height,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        backgroundColor: colors.background.primary,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {look !== 'picture' && (
        // On a phone the buttons keep their size on wider screens, not the
        // shell's 40px phone minimum.
        <div
          className="tw:max-sm:[&_[data-slot=button]]:min-h-0! tw:max-sm:[&_[data-slot=button]]:min-w-0!"
          style={{
            position: 'absolute',
            top: spacing.sm,
            left: spacing.sm,
            zIndex: 1,
            display: 'flex',
            gap: spacing.xs,
            background: colors.background.primary,
            borderRadius: spacing.radius.container,
            padding: spacing.xs,
          }}
        >
          <Button
            variant="outline"
            size="icon-xs"
            aria-label="Zoom in"
            disabled={view.zoom >= 20}
            onClick={() =>
              setView((current) => ({ ...current, zoom: Math.min(20, current.zoom * 1.5) }))
            }
          >
            +
          </Button>
          <Button
            variant="outline"
            size="icon-xs"
            aria-label="Zoom out"
            disabled={view.zoom <= 0.5}
            onClick={() =>
              setView((current) => ({ ...current, zoom: Math.max(0.5, current.zoom / 1.5) }))
            }
          >
            −
          </Button>
          <Button variant="outline" size="xs" onClick={() => setView(initialView)}>
            Reset view
          </Button>
        </div>
      )}
      {/* Map */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <ComposableMap
          projection={isHexMap ? 'geoEquirectangular' : 'geoAlbersUsa'}
          projectionConfig={
            isHexMap && hexFit
              ? { center: hexFit.center, scale: hexFit.scale }
              : { scale: Math.min(950, fullConfig.height * 1.8) }
          }
          width={SVG_WIDTH}
          height={fullConfig.height}
          style={{ width: '100%', height: '100%' }}
          // One named image, not 437 unnamed shapes: the ranked lists carry the values.
          role="img"
          aria-label={MAP_LABEL}
        >
          {look === 'picture' && geoSource ? (
            <FittedShapes geoJSON={geoSource}>{shapes}</FittedShapes>
          ) : (
            <ZoomableGroup
              center={view.center}
              zoom={view.zoom}
              // Browsers report trackpad pinch gestures as Ctrl+wheel.
              filterZoomEvent={(event) => {
                // react-simple-maps types this as SVGElement, but passes the native event.
                const input = event as unknown as MouseEvent;
                return (!input.ctrlKey || input.type === 'wheel') && !input.button;
              }}
              onMoveEnd={({ coordinates, zoom }) => setView({ center: coordinates, zoom })}
              minZoom={0.5}
              maxZoom={20}
            >
              {shapes}
            </ZoomableGroup>
          )}
        </ComposableMap>
      </div>

      {/* Color bar */}
      {fullConfig.showColorBar && (
        <ColorBar
          scaleColors={fullConfig.colorScale.colors}
          height={fullConfig.height}
          min={colorRange.min}
          max={colorRange.max}
          formatValue={fullConfig.formatValue}
          gradientId={gradientId}
        />
      )}

      {/* Tooltip */}
      {tooltip && (
        <div
          role="tooltip"
          data-export-exclude
          style={{
            position: 'absolute',
            left: tooltip.x + 12,
            top: tooltip.y - 30,
            background: colors.white,
            border: `1px solid ${colors.border.light}`,
            borderRadius: spacing.radius.element,
            padding: `${spacing.xs} ${spacing.sm}`,
            fontSize: typography.fontSize.xs,
            pointerEvents: 'none',
            zIndex: 10,
            boxShadow: `0 2px 6px ${colors.shadow.medium}`,
            whiteSpace: 'nowrap',
          }}
        >
          <div style={{ fontWeight: typography.fontWeight.semibold }}>{tooltip.label}</div>
          <div style={{ color: colors.gray[600] }}>{tooltip.value}</div>
        </div>
      )}
      {/* PolicyEngine logo watermark */}
      <div
        style={{
          position: 'absolute',
          bottom: spacing.xs,
          right: spacing.sm,
        }}
      >
        <ChartWatermark />
      </div>
    </div>
  );
}
