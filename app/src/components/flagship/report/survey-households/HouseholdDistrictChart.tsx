import { useCallback, useEffect, useMemo } from 'react';
import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import { clearedCanvas } from '@/components/flagship/report/survey-households/clearedCanvas';
import {
  districtCells,
  layoutDistricts,
  stateLabels,
  type DistrictCell,
  type DistrictLayoutInput,
} from '@/components/flagship/report/survey-households/districtLayout';
import HouseholdCard from '@/components/flagship/report/survey-households/HouseholdCard';
import {
  createNearestHouseholdSearch,
  drawHouseholdCircles,
  type NearestHouseholdSearch,
} from '@/components/flagship/report/survey-households/householdCircles';
import HouseholdLegend from '@/components/flagship/report/survey-households/HouseholdLegend';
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
import { MapZoomControls } from '@/components/visualization/MapZoomControls';
import { useMapZoom } from '@/components/visualization/useMapZoom';
import { usePhoneLayout } from '@/contexts/ColumnWidthContext';
import { colors, spacing, typography } from '@/designTokens';
import { formatNumber } from '@/utils/formatters';

/** The districts' cells: the hex map that the Districts tab draws. */
const HEX_MAP_PATH = '/data/geojson/congressional_districts_hex.geojson';

/** The hex map's width over its height, for the chart's place on the page until the file is in. */
const HEX_MAP_SHAPE = 1.39;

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

const NOTHING_NEAR: NearestHouseholdSearch = () => null;

interface HouseholdDistrictChartProps {
  households: V2SurveyHouseholds;
  size: HouseholdSizeChoice;
  colour: HouseholdColourChoice;
}

/**
 * One circle for each survey household, inside its congressional district's
 * cell of the hex map, on a canvas as the chart by income is, with the same
 * card. One scale sizes the circles of every cell. The map zooms and moves
 * as the Districts tab's map does, except that the wheel scrolls the page,
 * since the chart is as wide as the page's content.
 */
export default function HouseholdDistrictChart({
  households,
  size,
  colour,
}: HouseholdDistrictChartProps) {
  const isPhone = usePhoneLayout();
  const { element: plot, size: plotSize } = useElementSize();
  const { geoJSON, error } = useGeoJSONLoader(HEX_MAP_PATH);
  const map = useMemo(() => (geoJSON ? districtCells(geoJSON) : null), [geoJSON]);
  const labels = useMemo(() => (map ? stateLabels(map.cells) : []), [map]);

  const sizes = useMemo(() => householdSizes(households, size), [households, size]);
  const colours = useMemo(() => householdColours(households, colour), [households, colour]);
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
  } = useMapZoom<HTMLCanvasElement>({
    center: { x: (map?.width ?? 0) / 2, y: (map?.height ?? 0) / 2 },
    toMapPoint,
    unitsPerPixel: () => 1 / pixelsPerUnit,
    wheelScrollsPage: true,
  });
  /** How many pixels one of the map's units takes, as it is zoomed now. */
  const scale = view.k * pixelsPerUnit;
  const offsetX = view.x * pixelsPerUnit;
  const offsetY = view.y * pixelsPerUnit;

  useEffect(() => {
    if (!map || !plotSize) {
      return;
    }
    // A drag moves the map more often than the screen shows it: one drawing for each frame.
    const frame = requestAnimationFrame(() => {
      const context = canvas.current && clearedCanvas(canvas.current, plotSize);
      if (!context) {
        return;
      }
      context.translate(offsetX, offsetY);
      context.scale(scale, scale);
      drawCells(context, map.cells, 1 / scale);
      if (layout) {
        drawHouseholdCircles(context, layout.circles, colours);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [canvas, map, plotSize, layout, colours, scale, offsetX, offsetY]);

  const searchMap = useMemo(
    () => (layout ? createNearestHouseholdSearch(layout.circles) : NOTHING_NEAR),
    [layout]
  );
  const card = useHouseholdCard(layout, (x, y, reach) =>
    searchMap((x - offsetX) / scale, (y - offsetY) / scale, reach / scale)
  );
  const shownCircle = layout &&
    card.household !== null && {
      x: layout.circles.x[card.household] * scale + offsetX,
      y: layout.circles.y[card.household] * scale + offsetY,
      radius: layout.circles.radius[card.household] * scale,
    };
  const isInChart = ({ x, y }: { x: number; y: number }) =>
    !!plotSize && x >= 0 && y >= 0 && x <= plotSize.width && y <= plotSize.height;

  if (error) {
    return (
      // The chart reaches its panel's sides; this stands clear of them, as the legend does.
      <div style={{ padding: `0 ${spacing.lg}` }}>
        <ErrorState title="Could not load the map of districts" />
      </div>
    );
  }
  return (
    <Stack style={{ gap: spacing.md }}>
      <div
        ref={plot}
        style={{
          position: 'relative',
          aspectRatio: map ? map.width / map.height : HEX_MAP_SHAPE,
        }}
      >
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
            // Until the map is zoomed in, a finger that moves up or down scrolls the page.
            touchAction: view.k > 1 ? 'none' : 'pan-y',
          }}
        />
        <div
          aria-hidden
          style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}
        >
          {plotSize &&
            labels.map(({ state, x, y }) => (
              <span
                key={state}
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
                  // Readable over circles of any color.
                  textShadow: [-1, 1]
                    .flatMap((right) => [-1, 1].map((down) => [right, down]))
                    .map(([right, down]) => `${right}px ${down}px 1px ${colors.white}`)
                    .join(', '),
                }}
              >
                {state}
              </span>
            ))}
        </div>
        <MapZoomControls zoom={view.k} onZoom={zoomTo} onReset={reset} />
        {!layout && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
            <RunLoading label="Drawing households" />
          </div>
        )}
        {plotSize && card.household !== null && shownCircle && isInChart(shownCircle) && (
          <HouseholdCard
            rows={householdCard(households, card.household)}
            circle={shownCircle}
            chart={plotSize}
          />
        )}
      </div>
      <HouseholdLegend classes={colours.classes} />
    </Stack>
  );
}
