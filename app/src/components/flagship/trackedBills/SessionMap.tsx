import { useEffect, useId, useState } from 'react';
import { ComposableMap, Geographies, Geography } from 'react-simple-maps';
import { STATE_NAMES } from '@/api/billFeed';
import { Text } from '@/components/ui';
import { STATE_ABBREV_TO_FIPS } from '@/components/visualization/choropleth/utils';
import { colors, spacing, typography } from '@/designTokens';
import { SESSION_STATUS_LABELS, type SessionStatus } from '@/libs/flagship/stateSessions';
import SessionMapSkeleton, { SESSION_MAP_ASPECT_RATIO } from './SessionMapSkeleton';
import { SESSION_STATUS_FILL, SESSION_STATUS_INK } from './sessionStatusStyle';

/**
 * The session map: the 50 states and DC, each filled by where its
 * legislature's session stands today, with a count of PolicyEngine's
 * analyses on the states that have any. Every state is a button: click
 * it, or tab to it and press Enter or Space, to open its panel.
 *
 * The page loads this module on demand, so react-simple-maps and d3 stay
 * out of the page's first bundle; the boundaries come from the app's own
 * static files, not a CDN.
 */

/** us-atlas v3's states-10m.json (Census cartographic boundaries; see SOURCES.md). */
export const US_STATES_TOPOJSON_PATH = '/data/geojson/us_states_10m.topo.json';

/** The viewport us-atlas fits geoAlbersUsa to at scale 1300. */
const WIDTH = 975;
const HEIGHT = 610;
const PROJECTION_CONFIG = { scale: 1300 };

/** DC's location, and where its callout sits: out in the Atlantic, east of Virginia. */
const DC_COORDINATES: [number, number] = [-77.0369, 38.9072];
const DC_CALLOUT_OFFSET: [number, number] = [70, 58];

/**
 * Count markers that a state's centroid would put in a lake, off the
 * state, or on top of a neighbor's, nudged in SVG units. Large nudges
 * (the small northeastern states) get a leader line back to the state.
 */
const MARKER_OFFSETS: Record<string, [number, number]> = {
  FL: [12, 6],
  LA: [-10, 2],
  MI: [6, 12],
  KY: [6, 2],
  VT: [-34, -38],
  NH: [53, -11],
  MA: [48, -16],
  RI: [40, 4],
  CT: [40, 26],
  NJ: [38, 8],
  DE: [34, 4],
  MD: [42, 22],
};
const LEADER_MIN = 16;

/**
 * The count markers' and DC's label size. It is in the map's SVG units,
 * which scale with the map's width, so the app's pixel font sizes do not
 * apply to it.
 */
const MAP_LABEL_FONT_SIZE = 11;

const FIPS_TO_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(STATE_ABBREV_TO_FIPS)
    .map(([code, fips]) => [fips, code.toUpperCase()])
    .filter(([, code]) => code in STATE_NAMES)
);

type Topology = Record<string, unknown>;

const topologyCache: Record<string, Topology> = {};

function useStatesTopology(path: string) {
  const [topology, setTopology] = useState<Topology | null>(topologyCache[path] ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (topologyCache[path]) {
      setTopology(topologyCache[path]);
      return;
    }
    let cancelled = false;
    fetch(path)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Map boundaries failed: ${response.status}`);
        }
        return response.json();
      })
      .then((data: Topology) => {
        topologyCache[path] = data;
        if (!cancelled) {
          setTopology(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  return { topology, failed };
}

export interface SessionMapProps {
  /** The session year the map shows, for its accessible name. */
  year: number;
  /** Each state's and DC's session status, keyed by uppercase code. */
  statuses: Record<string, SessionStatus>;
  /** Where each session stands in a few words ("Day 23 of 88"), keyed by uppercase code. */
  progress: Record<string, string>;
  /** Published analyses per state, keyed by uppercase code. */
  counts: Record<string, number>;
  /** The selected state's uppercase code. */
  selected: string | null;
  onSelect: (code: string) => void;
}

const analysesText = (count: number) =>
  count > 0 ? `${count} ${count === 1 ? 'analysis' : 'analyses'}` : 'no analyses';

/** The state's button name: its name, status, where it stands and its analyses. */
export function stateMapLabel(
  code: string,
  status: SessionStatus,
  progress: string,
  count: number
): string {
  const label = SESSION_STATUS_LABELS[status];
  // Mid-sentence, so the first letter drops to lowercase ("Day 23" → "day 23"; "Jan" stays).
  const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
  const detail = progress && progress !== label ? `, ${lower(progress)}` : '';
  return `${STATE_NAMES[code] ?? code}: ${lower(label)}${detail}, ${analysesText(count)}`;
}

interface Hover {
  code: string;
  x: number;
  y: number;
}

function CountMarker({ count, x, y }: { count: number; x: number; y: number }) {
  const radius = count > 9 ? 12 : 10;
  return (
    <g transform={`translate(${x}, ${y})`} aria-hidden style={{ pointerEvents: 'none' }}>
      <circle r={radius} fill={colors.white} stroke={colors.primary[800]} strokeWidth={1.5} />
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={MAP_LABEL_FONT_SIZE}
        fontWeight={typography.fontWeight.bold}
        fontFamily={typography.fontFamily.primary}
        fill={colors.primary[800]}
      >
        {count}
      </text>
    </g>
  );
}

const activateOnKey = (event: React.KeyboardEvent, select: () => void) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    select();
  }
};

export default function SessionMap({
  year,
  statuses,
  progress,
  counts,
  selected,
  onSelect,
}: SessionMapProps) {
  const { topology, failed } = useStatesTopology(US_STATES_TOPOJSON_PATH);
  const [hover, setHover] = useState<Hover | null>(null);
  const tooltipId = useId();

  if (failed) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          aspectRatio: SESSION_MAP_ASPECT_RATIO,
        }}
      >
        <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          Could not load the map. Pick a state from the list instead.
        </Text>
      </div>
    );
  }

  if (!topology) {
    return <SessionMapSkeleton />;
  }

  const describe = (code: string) => ({
    status: statuses[code] ?? 'unknown',
    progress: progress[code] ?? '',
    count: counts[code] ?? 0,
  });
  const hovered = hover ? { ...hover, ...describe(hover.code) } : null;
  /** The hovered or focused state names the tooltip as its description. */
  const describedBy = (code: string) => (hover?.code === code ? tooltipId : undefined);

  return (
    <div style={{ position: 'relative', width: '100%' }} onMouseLeave={() => setHover(null)}>
      <ComposableMap
        projection="geoAlbersUsa"
        projectionConfig={PROJECTION_CONFIG}
        width={WIDTH}
        height={HEIGHT}
        role="group"
        aria-label={`Map of the ${year} legislative sessions by state`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      >
        <Geographies geography={topology}>
          {({ geographies, path, projection }) => {
            const states = geographies
              .map((geo) => ({ geo, code: FIPS_TO_CODE[String(geo.id)] }))
              .filter((entry) => entry.code)
              .sort((a, b) => (STATE_NAMES[a.code] ?? '').localeCompare(STATE_NAMES[b.code] ?? ''));
            const centroids: Record<string, [number, number]> = {};
            for (const { geo, code } of states) {
              const [x, y] = path.centroid(geo);
              if (Number.isFinite(x) && Number.isFinite(y)) {
                centroids[code] = [x, y];
              }
            }
            const dcPoint = projection(DC_COORDINATES);
            const dcCallout: [number, number] | null = dcPoint
              ? [dcPoint[0] + DC_CALLOUT_OFFSET[0], dcPoint[1] + DC_CALLOUT_OFFSET[1]]
              : null;
            const dc = describe('DC');
            const outlined = [...new Set([hover?.code, selected])].filter(
              (code): code is string => !!code && code !== 'DC'
            );

            const showHover = (code: string, point?: [number, number]) => {
              const at = point ?? centroids[code];
              if (at) {
                setHover({ code, x: at[0], y: at[1] });
              }
            };

            return (
              <>
                {states.map(({ geo, code }) => {
                  const info = describe(code);
                  const fill = SESSION_STATUS_FILL[info.status];
                  if (code === 'DC') {
                    // Too small to click: the callout below is DC's button.
                    return (
                      <path
                        key={geo.rsmKey}
                        d={geo.svgPath}
                        fill={fill}
                        stroke={colors.white}
                        strokeWidth={0.5}
                        aria-hidden
                      />
                    );
                  }
                  return (
                    <Geography
                      key={geo.rsmKey}
                      geography={geo}
                      role="button"
                      aria-label={stateMapLabel(code, info.status, info.progress, info.count)}
                      aria-describedby={describedBy(code)}
                      aria-pressed={selected === code}
                      onClick={() => onSelect(code)}
                      onKeyDown={(event) => activateOnKey(event, () => onSelect(code))}
                      onMouseEnter={() => showHover(code)}
                      onFocus={() => showHover(code)}
                      onBlur={() => setHover(null)}
                      fill={fill}
                      stroke={colors.white}
                      strokeWidth={0.75}
                      style={{
                        default: { outline: 'none', cursor: 'pointer' },
                        hover: { outline: 'none', cursor: 'pointer' },
                        pressed: { outline: 'none', cursor: 'pointer' },
                      }}
                    />
                  );
                })}

                {/* Hovered, focused and selected states drawn again on top, so no neighbor hides their outline. */}
                {outlined.map((code) => {
                  const entry = states.find((state) => state.code === code);
                  return entry ? (
                    <path
                      key={`outline-${code}`}
                      d={entry.geo.svgPath}
                      fill="none"
                      stroke={code === selected ? colors.primary[900] : colors.primary[700]}
                      strokeWidth={code === selected ? 2.5 : 1.75}
                      strokeLinejoin="round"
                      aria-hidden
                      style={{ pointerEvents: 'none' }}
                    />
                  ) : null;
                })}

                {states.map(({ code }) => {
                  const count = counts[code] ?? 0;
                  const centroid = centroids[code];
                  if (!count || !centroid || code === 'DC') {
                    return null;
                  }
                  const [dx, dy] = MARKER_OFFSETS[code] ?? [0, 0];
                  const x = centroid[0] + dx;
                  const y = centroid[1] + dy;
                  return (
                    <g key={`count-${code}`}>
                      {Math.hypot(dx, dy) >= LEADER_MIN && (
                        <line
                          x1={centroid[0]}
                          y1={centroid[1]}
                          x2={x}
                          y2={y}
                          stroke={colors.primary[800]}
                          strokeWidth={1}
                          aria-hidden
                        />
                      )}
                      <CountMarker count={count} x={x} y={y} />
                    </g>
                  );
                })}

                {dcPoint && dcCallout && (
                  <g>
                    {/* DC's dot, a leader line, and its button out at sea. */}
                    <line
                      x1={dcPoint[0]}
                      y1={dcPoint[1]}
                      x2={dcCallout[0]}
                      y2={dcCallout[1]}
                      stroke={colors.gray[500]}
                      strokeWidth={1}
                      aria-hidden
                    />
                    <circle
                      cx={dcPoint[0]}
                      cy={dcPoint[1]}
                      r={2}
                      fill={colors.gray[700]}
                      aria-hidden
                    />
                    <g
                      role="button"
                      tabIndex={0}
                      aria-label={stateMapLabel('DC', dc.status, dc.progress, dc.count)}
                      aria-describedby={describedBy('DC')}
                      aria-pressed={selected === 'DC'}
                      transform={`translate(${dcCallout[0]}, ${dcCallout[1]})`}
                      onClick={() => onSelect('DC')}
                      onKeyDown={(event) => activateOnKey(event, () => onSelect('DC'))}
                      onMouseEnter={() => showHover('DC', dcCallout)}
                      onFocus={() => showHover('DC', dcCallout)}
                      onBlur={() => setHover(null)}
                      style={{ cursor: 'pointer', outline: 'none' }}
                    >
                      <rect
                        x={-17}
                        y={-12}
                        width={34}
                        height={24}
                        rx={4}
                        fill={SESSION_STATUS_FILL[dc.status]}
                        stroke={
                          selected === 'DC' || hover?.code === 'DC'
                            ? colors.primary[900]
                            : colors.gray[500]
                        }
                        strokeWidth={selected === 'DC' ? 2.5 : 1}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={MAP_LABEL_FONT_SIZE}
                        fontWeight={typography.fontWeight.bold}
                        fontFamily={typography.fontFamily.primary}
                        fill={SESSION_STATUS_INK[dc.status]}
                        style={{ pointerEvents: 'none' }}
                      >
                        DC
                      </text>
                      {dc.count > 0 && <CountMarker count={dc.count} x={26} y={-12} />}
                    </g>
                  </g>
                )}
              </>
            );
          }}
        </Geographies>
      </ComposableMap>

      {hovered && (
        <div
          id={tooltipId}
          role="tooltip"
          style={{
            position: 'absolute',
            left: `${(hovered.x / WIDTH) * 100}%`,
            top: `${(hovered.y / HEIGHT) * 100}%`,
            transform: `translate(-50%, calc(-100% - ${spacing.md}))`,
            background: colors.white,
            border: `1px solid ${colors.border.light}`,
            borderRadius: spacing.radius.element,
            padding: `${spacing.xs} ${spacing.sm}`,
            fontSize: typography.fontSize.xs,
            fontFamily: typography.fontFamily.primary,
            pointerEvents: 'none',
            zIndex: 10,
            boxShadow: `0 2px 6px ${colors.shadow.medium}`,
            whiteSpace: 'nowrap',
          }}
        >
          <div style={{ fontWeight: typography.fontWeight.semibold, color: colors.text.primary }}>
            {STATE_NAMES[hovered.code] ?? hovered.code}
          </div>
          <div style={{ color: colors.text.secondary }}>
            {SESSION_STATUS_LABELS[hovered.status]}
            {hovered.progress && hovered.progress !== SESSION_STATUS_LABELS[hovered.status]
              ? ` · ${hovered.progress}`
              : ''}
          </div>
          <div style={{ color: colors.text.secondary }}>
            {hovered.count > 0 ? analysesText(hovered.count) : 'No analyses yet'}
          </div>
        </div>
      )}
    </div>
  );
}
