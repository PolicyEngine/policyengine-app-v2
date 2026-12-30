import { useCallback, useLayoutEffect, useMemo } from 'react';
import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import { clearedCanvas } from '@/components/flagship/report/survey-households/clearedCanvas';
import {
  districtCells,
  layoutDistricts,
  stateLabels,
  type DistrictCell,
  type DistrictLayoutInput,
} from '@/components/flagship/report/survey-households/districtLayout';
import DrawingHouseholds from '@/components/flagship/report/survey-households/DrawingHouseholds';
import HouseholdCard from '@/components/flagship/report/survey-households/HouseholdCard';
import {
  createNearestHouseholdSearch,
  drawHouseholdCircles,
  type NearestHouseholdSearch,
} from '@/components/flagship/report/survey-households/householdCircles';
import HouseholdLegend from '@/components/flagship/report/survey-households/HouseholdLegend';
import HouseholdRing, {
  type MarkedCircle,
} from '@/components/flagship/report/survey-households/HouseholdRing';
import {
  householdCard,
  householdColours,
  householdSizes,
  type HouseholdColourChoice,
  type HouseholdSizeChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import {
  useCircleLayout,
  type CircleLayoutMethod,
} from '@/components/flagship/report/survey-households/useCircleLayout';
import { useElementSize } from '@/components/flagship/report/survey-households/useElementSize';
import { useHouseholdCard } from '@/components/flagship/report/survey-households/useHouseholdCard';
import { ErrorState } from '@/components/flagship/states';
import { Stack } from '@/components/ui';
import { useGeoJSONLoader } from '@/components/visualization/choropleth/useGeoJSONLoader';
import { stateDistrictFeatures } from '@/components/visualization/choropleth/utils';
import { MapZoomControls } from '@/components/visualization/MapZoomControls';
import { useMapZoom } from '@/components/visualization/useMapZoom';
import { usePhoneLayout } from '@/contexts/ColumnWidthContext';
import { colors, spacing, typography } from '@/designTokens';
import { formatNumber } from '@/utils/formatters';

/** The districts' cells: the hex map that the Districts tab draws. */
const HEX_MAP_PATH = '/data/geojson/congressional_districts_hex.geojson';

/**
 * The hex map's width over its height, for the chart's place on the page
 * until the file is in: a state's chart takes it too, until its own cells'
 * shape is known, within the same greatest height.
 */
const HEX_MAP_SHAPE = 1.39;

/** A state's chart is at most as tall as the chart by income can be. */
const STATE_CHART_GREATEST_HEIGHT = 720;

/**
 * The height in pixels of the band above a state's map that holds its zoom
 * buttons: `MapZoomControls` sits 8 px down, with 4 px of padding around
 * buttons 24 px tall, so it ends 40 px down, where the map starts.
 */
const ZOOM_BUTTONS_BAND = 40;

const DISTRICT_LAYOUT: CircleLayoutMethod<DistrictLayoutInput> = {
  layOut: layoutDistricts,
  startWorker: () =>
    new Worker(new URL('./districtLayout.worker.ts', import.meta.url), { type: 'module' }),
};

/** Traces every cell's outline, in a line `lineWidth` of the map's units wide. */
function drawCells(
  context: CanvasRenderingContext2D,
  cells: readonly DistrictCell[],
  lineWidth: number
) {
  context.beginPath();
  for (const [[startX, startY], ...corners] of cells.flatMap(({ rings }) => rings)) {
    context.moveTo(startX, startY);
    corners.forEach(([x, y]) => context.lineTo(x, y));
    context.closePath();
  }
  context.lineWidth = lineWidth;
  context.strokeStyle = colors.border.light;
  context.stroke();
}

/** A white outline 2 pixels wide, so that a state's code is readable over circles of any color. */
const LABEL_OUTLINE = [-2, -1, 0, 1, 2]
  .flatMap((right) => [-2, -1, 0, 1, 2].map((down) => `${right}px ${down}px 0 ${colors.white}`))
  .join(', ');

const NOTHING_NEAR: NearestHouseholdSearch = () => null;

interface HouseholdDistrictChartProps {
  households: V2SurveyHouseholds;
  size: HouseholdSizeChoice;
  colour: HouseholdColourChoice;
  /** The code of the state whose households are coloured, by state. */
  highlightedState: string;
  /** A state report's state, by its two-letter code: the chart draws its cells alone. */
  state?: string;
}

/**
 * One circle for each survey household, inside its congressional district's
 * cell of the hex map, on a canvas as the chart by income is, with the same
 * card. One scale sizes the circles of every cell. The map zooms and moves
 * as the Districts tab's map does, except that the wheel, and a finger that
 * moves up or down before it is zoomed in, scroll the page, since the chart
 * covers much of it. On a state report it draws that state's cells alone, as
 * large as fit: as wide as the page's content, at most 720 px tall, and in
 * the middle where that makes it narrower. A state's cells can reach the
 * top left corner, where the zoom buttons sit over every other map, so on a
 * state report the buttons sit in a band above the map instead.
 */
export default function HouseholdDistrictChart({
  households,
  size,
  colour,
  highlightedState,
  state,
}: HouseholdDistrictChartProps) {
  const isPhone = usePhoneLayout();
  const { element: plot, size: plotSize } = useElementSize();
  const { geoJSON, error } = useGeoJSONLoader(HEX_MAP_PATH);
  const map = useMemo(
    () =>
      geoJSON &&
      districtCells(
        state ? { ...geoJSON, features: stateDistrictFeatures(geoJSON, state) } : geoJSON
      ),
    [geoJSON, state]
  );
  const labels = useMemo(() => (map ? stateLabels(map.cells) : []), [map]);

  const sizes = useMemo(() => householdSizes(households, size), [households, size]);
  const colours = useMemo(
    () => householdColours(households, colour, highlightedState),
    [households, colour, highlightedState]
  );
  const layoutInput = useMemo(
    () =>
      map ? { cells: map.cells, districts: households.congressional_district_geoid, sizes } : null,
    [map, households, sizes]
  );
  const layout = useCircleLayout(layoutInput, DISTRICT_LAYOUT);

  /** How many pixels one of the map's units takes, before any zoom. */
  const pixelsPerUnit = map && plotSize ? plotSize.width / map.width : 1;
  const toMapPoint = useCallback(
    (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
      const { left, top } = canvas.getBoundingClientRect();
      return { x: (clientX - left) / pixelsPerUnit, y: (clientY - top) / pixelsPerUnit };
    },
    [pixelsPerUnit]
  );
  const {
    mapRef: canvas,
    view,
    handlers: zoomHandlers,
    zoomTo,
    reset,
    touchAction,
  } = useMapZoom<HTMLCanvasElement>({
    enabled: map !== null,
    center: { x: (map?.width ?? 0) / 2, y: (map?.height ?? 0) / 2 },
    toMapPoint,
    unitsPerPixel: () => 1 / pixelsPerUnit,
    letsPageScroll: true,
  });
  /** How many pixels one of the map's units takes, as it is zoomed now. */
  const scale = view.zoom * pixelsPerUnit;
  const offsetX = view.x * pixelsPerUnit;
  const offsetY = view.y * pixelsPerUnit;

  // Before the browser shows the page again, so the circles move with the codes and the card.
  useLayoutEffect(() => {
    const context = map && plotSize && canvas.current && clearedCanvas(canvas.current, plotSize);
    if (!context) {
      return;
    }
    context.translate(offsetX, offsetY);
    context.scale(scale, scale);
    drawCells(context, map.cells, 1 / scale);
    if (layout) {
      drawHouseholdCircles(context, layout.circles, colours, {
        left: -offsetX / scale,
        top: -offsetY / scale,
        right: (plotSize.width - offsetX) / scale,
        bottom: (plotSize.height - offsetY) / scale,
      });
    }
  }, [canvas, map, plotSize, layout, colours, scale, offsetX, offsetY]);

  const searchMap = useMemo(
    () => (layout ? createNearestHouseholdSearch(layout.circles) : NOTHING_NEAR),
    [layout]
  );
  const card = useHouseholdCard(layout, (x, y, reach) =>
    searchMap((x - offsetX) / scale, (y - offsetY) / scale, reach / scale)
  );
  const cardCircle = layout &&
    card.household !== null && {
      x: layout.circles.x[card.household] * scale + offsetX,
      y: layout.circles.y[card.household] * scale + offsetY,
      radius: layout.circles.radius[card.household] * scale,
    };
  const isPartlyInChart = ({ x, y, radius }: MarkedCircle) =>
    !!plotSize &&
    x + radius > 0 &&
    y + radius > 0 &&
    x - radius < plotSize.width &&
    y - radius < plotSize.height;
  const shownCircle = cardCircle && isPartlyInChart(cardCircle) ? cardCircle : null;

  if (error) {
    return (
      // The chart reaches its panel's sides; this stands clear of them, as the legend does.
      <div style={{ padding: `0 ${spacing.lg}` }}>
        <ErrorState title="Could not load the map of districts" />
      </div>
    );
  }
  const shape = map ? map.width / map.height : HEX_MAP_SHAPE;
  const zoomControls = map && <MapZoomControls zoom={view.zoom} onZoom={zoomTo} onReset={reset} />;
  return (
    <Stack style={{ gap: spacing.md }}>
      <div
        style={
          state
            ? {
                position: 'relative',
                width: '100%',
                maxWidth: STATE_CHART_GREATEST_HEIGHT * shape,
                marginLeft: 'auto',
                marginRight: 'auto',
                paddingTop: ZOOM_BUTTONS_BAND,
              }
            : undefined
        }
      >
        <div ref={plot} style={{ position: 'relative', aspectRatio: shape }}>
          <canvas
            ref={canvas}
            role="img"
            aria-label={`${formatNumber(households.household_count, 'us')} households by congressional district`}
            onPointerDown={(event) => {
              zoomHandlers.onPointerDown?.(event);
              card.handlers.onPointerDown(event);
            }}
            onPointerMove={(event) => {
              zoomHandlers.onPointerMove?.(event);
              // A mouse that drags the map opens no card on its way.
              if (event.buttons === 0) {
                card.handlers.onPointerMove(event);
              }
            }}
            onPointerUp={zoomHandlers.onPointerUp}
            onPointerCancel={zoomHandlers.onPointerCancel}
            onPointerLeave={card.handlers.onPointerLeave}
            onClickCapture={zoomHandlers.onClickCapture}
            onClick={card.handlers.onClick}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              cursor: 'grab',
              userSelect: 'none',
              WebkitUserSelect: 'none',
              touchAction,
            }}
          />
          <div
            aria-hidden
            style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}
          >
            {plotSize &&
              labels.map(({ state: labelState, x, y }) => (
                <span
                  key={labelState}
                  style={{
                    position: 'absolute',
                    left: x * scale + offsetX,
                    top: y * scale + offsetY,
                    transform: 'translate(-50%, -50%)',
                    fontFamily: typography.fontFamily.primary,
                    fontSize: isPhone ? 9 : typography.fontSize.xs,
                    fontWeight: typography.fontWeight.semibold,
                    lineHeight: 1,
                    color: colors.text.primary,
                    textShadow: LABEL_OUTLINE,
                  }}
                >
                  {labelState}
                </span>
              ))}
            {shownCircle && <HouseholdRing circle={shownCircle} />}
          </div>
          {!state && zoomControls}
          {!layout && <DrawingHouseholds />}
          {plotSize && card.household !== null && shownCircle && (
            <HouseholdCard
              rows={householdCard(households, card.household)}
              circle={shownCircle}
              chart={plotSize}
            />
          )}
        </div>
        {state && zoomControls}
      </div>
      <HouseholdLegend classes={colours.classes} />
    </Stack>
  );
}
