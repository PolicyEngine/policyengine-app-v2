import { useEffect, useMemo, useRef, useState } from 'react';
import { IconFocusCentered, IconMinus, IconPlus } from '@tabler/icons-react';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import { colors, spacing, typography } from '@/designTokens';
import type { DistrictShape, MapShape } from '@/hooks/useExploreData';
import { mapColor } from '@/libs/flagship/explore/mapScale';

export interface MapRow {
  /** A state's two-letter code ("OH"), or a district's id ("OH-09"). */
  code: string;
  name: string;
  /** The formatted value. */
  value: string;
  /** The place on the scale, 0 to 1. */
  position: number;
}

interface PlaceMapProps {
  states: MapShape[];
  /** The district shapes; they load after the states. */
  districts?: DistrictShape[];
  /** Every state with a value, highest first. */
  rows: MapRow[];
  /** Every district with a value, highest first. */
  districtRows: MapRow[];
  /** The chosen state's code, or null for the whole country. */
  selected: string | null;
  /** The chosen district's id, or null. */
  selectedDistrict: string | null;
  /** The state under the pointer, here or in the skyline. */
  hot: string | null;
  /** The formatted values at the two ends of the color scale. */
  legend?: { low: string; high: string };
  /** Pixels on the right that the page's column covers; the map keeps clear of them. */
  clearRight: number;
  /** The box at the top left that the page's header covers: the map and its labels keep out of it. */
  reserved?: { width: number; height: number };
  /** A phone: the map does not zoom or pan, so the page can scroll, and few labels show. */
  compact: boolean;
  onHover: (code: string | null) => void;
  onSelect: (code: string | null) => void;
  onSelectDistrict: (id: string) => void;
}

const MAP_WIDTH = 960;
const MAP_HEIGHT = 600;
/** How far in the wheel can go, as a multiple of the whole-country view. */
const ZOOM_MAX = 16;
/**
 * The wheel's zoom. One notch of a mouse wheel is about 100 pixels: at this rate a notch
 * changes the scale by 26%, so four or five notches go from the country to one state.
 */
const ZOOM_PER_PIXEL = 0.003;
/** A pinch on a trackpad sends small steps; this makes a full pinch equal to about five notches. */
const PINCH_GAIN = 6;
/** The most one wheel event can ask for, so a fast flick does not throw the map. */
const ZOOM_STEP_MAX = 240;
/** The map closes this share of the way to the asked scale about every 90 ms. */
const ZOOM_MS = 90;
/** One press of a zoom button, in wheel pixels: two notches. */
const BUTTON_STEP = 200;
const FLY_MS = 750;
const COLOR_MS = 140;
const HOVER_MS = 140;
const REVEAL_MS = 260;
/** Districts fade in between these multiples of the whole-country view. */
const DISTRICTS_FROM = 1.9;
const DISTRICTS_FULL = 2.7;
/** Past this multiple of the fitted view, every label that has room shows. */
const LABELS_ALL = 1.5;
/** How much brighter the shape under the pointer is. */
const LIT = 0.14;
/** How far the other places fade once one is chosen. */
const OTHERS_FADE = 0.6;
/** A label stands this many pixels above its place, on a thin line. */
const LEADER = 18;
/** Small eastern states: their labels stand out at sea, in a column. */
const CALLOUT_STATES = ['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC'];
const CALLOUT_X = MAP_WIDTH - 22;
const CALLOUT_GAP = 21;

type Rgb = [number, number, number];
type Box = [number, number, number, number];

function rgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const REST: Rgb = rgb(colors.gray[200]);
/** The faded places go to a pale teal, not to grey, so a dark state keeps its hue. */
const FADE: Rgb = rgb(colors.primary[50]);

function mix(from: Rgb, to: Rgb, share: number): Rgb {
  return [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
  ];
}

/** One state or district on the map. */
interface Mark {
  id: string;
  /** The state's code; a state's own for a state. */
  state: string;
  path: Path2D;
  box: Box;
  center: [number, number];
  color: Rgb;
  toColor: Rgb;
  /** 0 to 1: how far the shape has brightened under the pointer. */
  lift: number;
  /** The fill as CSS, written again only when the color or the lift changes. */
  css: string;
  /** Where the label of a small eastern state stands, out at sea. */
  callout?: [number, number];
}

/** The map on the screen: a map point `p` is drawn at `p * k + (x, y)`. */
interface View {
  k: number;
  x: number;
  y: number;
}

interface LabelPlan {
  /** The order in which labels claim room: the highest and the lowest come first. */
  order: string[];
  /** The labels that show before a zoom: a few from each end. */
  few: Set<string>;
  /** Each row by its code, for the label under the pointer. */
  info: Map<string, MapRow>;
}

interface Engine {
  wake: () => void;
  fit: () => void;
  /** Sets where each shape's color is going. */
  retarget: () => void;
  setDistricts: (shapes: DistrictShape[]) => void;
  /** Moves the view to the chosen state, or to the country: a glide, or at once. */
  flyToScope: (atOnce?: boolean) => void;
  zoomBy: (pixels: number) => void;
  dispose: () => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function cssOf(color: Rgb, lift: number): string {
  const lit = 1 + LIT * lift;
  return `rgb(${Math.min(255, Math.round(color[0] * lit))} ${Math.min(255, Math.round(color[1] * lit))} ${Math.min(255, Math.round(color[2] * lit))})`;
}

/** The highest, the lowest, the second highest, the second lowest, and so on. */
function endsFirst(rows: MapRow[]): string[] {
  const order: string[] = [];
  for (let i = 0, j = rows.length - 1; i <= j; i++, j--) {
    order.push(rows[i].code);
    if (j > i) {
      order.push(rows[j].code);
    }
  }
  return order;
}

const controlButton = {
  display: 'grid',
  placeItems: 'center',
  width: 32,
  height: 32,
  padding: 0,
  border: 0,
  background: 'none',
  color: colors.gray[700],
  cursor: 'pointer',
} as const;

/**
 * The Explore page's map: the states on an Albers projection, each as
 * dark as its value. A chosen state fills the view and shows its
 * districts; a zoom shows every district. The wheel zooms to the point
 * under the pointer and a drag moves the map. The page's skyline lists
 * the same values for keyboards and screen readers.
 */
export default function PlaceMap({
  states,
  districts,
  rows,
  districtRows,
  selected,
  selectedDistrict,
  hot,
  legend,
  clearRight,
  reserved,
  compact,
  onHover,
  onSelect,
  onSelectDistrict,
}: PlaceMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const labelRefs = useRef(new Map<string, SVGGElement>());
  const strongRefs = useRef<(SVGGElement | null)[]>([null, null]);
  /** The view last flown to; undefined before an engine's first move. */
  const flown = useRef<string | null | undefined>(undefined);
  /** True after the user's own zoom or pan: the reset button shows. */
  const [moved, setMoved] = useState(false);

  // The labels on leader lines: the chosen state's districts, or the states.
  const scopeRows = useMemo(
    () => (selected ? districtRows.filter((row) => row.code.startsWith(`${selected}-`)) : rows),
    [rows, districtRows, selected]
  );
  const info = useMemo(
    () => new Map([...rows, ...districtRows].map((row) => [row.code, row])),
    [rows, districtRows]
  );
  const plan = useMemo<LabelPlan>(() => {
    const count = compact ? 2 : 3;
    return {
      order: endsFirst(scopeRows),
      few: new Set(
        [...scopeRows.slice(0, count), ...scopeRows.slice(-count)].map((row) => row.code)
      ),
      info,
    };
  }, [scopeRows, info, compact]);

  /** What the frame loop reads; no frame reads React state. */
  const live = useRef({
    plan,
    selected,
    selectedDistrict,
    hot,
    compact,
    clearRight,
    reserved,
    legend: !!legend,
    onHover,
    onSelect,
    onSelectDistrict,
    setMoved,
  });
  live.current = {
    plan,
    selected,
    selectedDistrict,
    hot,
    compact,
    clearRight,
    reserved,
    legend: !!legend,
    onHover,
    onSelect,
    onSelectDistrict,
    setMoved,
  };

  // The engine: built once for the state shapes, driven through refs after
  // that, so a hover or a new measure never builds the map again.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || typeof Path2D === 'undefined') {
      return undefined;
    }
    // A second, tiny canvas answers "is this point in this shape": its transform never changes.
    const hit = document.createElement('canvas').getContext('2d');
    const projection = geoAlbersUsa().fitExtent(
      [
        [0, 0],
        [MAP_WIDTH, MAP_HEIGHT],
      ],
      { type: 'FeatureCollection', features: states }
    );
    const path = geoPath(projection);

    const makeMark = (shape: MapShape | DistrictShape, state: string): Mark | null => {
      const d = path(shape);
      if (!d) {
        return null;
      }
      const [[x0, y0], [x1, y1]] = path.bounds(shape);
      return {
        id: shape.properties.id,
        state,
        path: new Path2D(d),
        box: [x0, y0, x1, y1],
        center: path.centroid(shape),
        color: [...REST],
        toColor: [...REST],
        lift: 0,
        css: cssOf(REST, 0),
      };
    };

    const marks = new Map<string, Mark>();
    const stateMarks: Mark[] = [];
    let districtMarks: Mark[] = [];
    const districtsOf = new Map<string, Mark[]>();
    for (const shape of states) {
      const mark = makeMark(shape, shape.properties.id);
      if (mark) {
        stateMarks.push(mark);
        marks.set(mark.id, mark);
      }
    }
    // The callouts stand in a column east of the coast, north to south.
    let calloutY = -Infinity;
    for (const mark of CALLOUT_STATES.map((code) => marks.get(code))
      .filter((mark): mark is Mark => !!mark)
      .sort((a, b) => a.center[1] - b.center[1])) {
      calloutY = Math.max(mark.center[1] - 26, calloutY + CALLOUT_GAP);
      mark.callout = [CALLOUT_X, calloutY];
    }

    const still = prefersReducedMotion();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = { width: 1, height: 1 };
    /** The part of the canvas the map may use: clear of the header, the column and the legend. */
    const room = { left: 0, top: 0, right: 1, bottom: 1 };
    const view: View = { k: 1, x: 0, y: 0 };
    const home: View = { k: 1, x: 0, y: 0 };
    /** The scale of the view last flown to: the labels count the zoom from it. */
    let scopeK = 1;
    let fly: {
      from: { k: number; cx: number; cy: number };
      to: { k: number; cx: number; cy: number };
      start: number;
    } | null = null;
    /** The scale the wheel asked for, as a logarithm; null when the wheel is at rest. */
    let zoomGoal: number | null = null;
    let zoomAnchor: [number, number] = [0, 0];
    /** 0 to 1: how far the chosen state's districts have faded in. */
    let reveal = 0;
    let revealFor: string | null = null;
    let frame = 0;
    let lastFrame = 0;
    let awake = 0;
    /** The state and the district under the pointer, as last told to the page. */
    let hovered: string | null = null;
    let hotDistrict: string | null = null;
    let pointer: [number, number] | null = null;
    /** The pointers that are down, for a drag (one) or a pinch (two). */
    const down = new Map<number, [number, number]>();
    let pressedAt: [number, number] | null = null;
    let dragging = false;
    let userMoved = false;

    const roomCenter = (): [number, number] => [
      (room.left + room.right) / 2,
      (room.top + room.bottom) / 2,
    ];
    const centerOf = (v: View) => {
      const [cx, cy] = roomCenter();
      return { k: v.k, cx: (cx - v.x) / v.k, cy: (cy - v.y) / v.k };
    };
    const place = (v: View, at: { k: number; cx: number; cy: number }) => {
      const [cx, cy] = roomCenter();
      v.k = at.k;
      v.x = cx - at.cx * at.k;
      v.y = cy - at.cy * at.k;
    };
    /** The view that holds a box of the map in the room, with a share of the room left free. */
    const fitBox = (box: Box, fill: number): { k: number; cx: number; cy: number } => {
      const k = Math.min(
        (room.right - room.left) / Math.max(1, box[2] - box[0]),
        (room.bottom - room.top) / Math.max(1, box[3] - box[1])
      );
      return { k: k * fill, cx: (box[0] + box[2]) / 2, cy: (box[1] + box[3]) / 2 };
    };
    const scopeView = () => {
      const chosen = live.current.selected ? marks.get(live.current.selected) : undefined;
      const whole = fitBox([0, 0, MAP_WIDTH, MAP_HEIGHT], 1);
      if (!chosen) {
        return whole;
      }
      const near = fitBox(chosen.box, 0.85);
      near.k = clamp(near.k, whole.k * 1.6, whole.k * 9);
      return near;
    };
    /** The middle of the room stays over the map, so the map cannot leave the view. */
    const keepInView = () => {
      const at = centerOf(view);
      at.cx = clamp(at.cx, 0, MAP_WIDTH);
      at.cy = clamp(at.cy, 0, MAP_HEIGHT);
      place(view, at);
    };
    const markMoved = () => {
      if (!userMoved) {
        userMoved = true;
        live.current.setMoved(true);
      }
    };

    const wake = () => {
      awake = Math.max(awake, 3);
      if (!frame) {
        frame = requestAnimationFrame(draw);
      }
    };

    const inBox = (box: Box, x: number, y: number) =>
      x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3];
    const inMark = (mark: Mark, x: number, y: number) =>
      inBox(mark.box, x, y) && !!hit?.isPointInPath(mark.path, x, y);
    /**
     * How visible a state's districts are. With a state chosen, only that state shows its
     * districts; with none, a zoom shows the districts of every state.
     */
    const zoomShow = () =>
      live.current.selected
        ? 0
        : clamp((view.k / home.k - DISTRICTS_FROM) / (DISTRICTS_FULL - DISTRICTS_FROM), 0, 1);
    const showOf = (state: string, byZoom: number) =>
      Math.max(byZoom, state === revealFor ? reveal : 0);

    const pick = ([px, py]: [number, number]) => {
      const x = (px - view.x) / view.k;
      const y = (py - view.y) / view.k;
      const state = stateMarks.find((mark) => inMark(mark, x, y));
      let district: Mark | undefined;
      if (state && showOf(state.id, zoomShow()) > 0.5) {
        district = districtsOf.get(state.id)?.find((mark) => inMark(mark, x, y));
      }
      return { state: state?.id ?? null, district: district?.id ?? null };
    };

    const rects: Box[] = [];
    const hide = (element: SVGGElement) => {
      if (element.style.opacity !== '0') {
        element.style.opacity = '0';
      }
    };
    const show = (element: SVGGElement) => {
      if (element.style.opacity !== '1') {
        element.style.opacity = '1';
      }
    };
    /**
     * Puts each label over its place, in this frame, with no React render.
     * The place under the pointer and the chosen district come first, then
     * the highest and the lowest; a label that would cover one already
     * placed, or the header, fades out.
     */
    const placeLabels = () => {
      const {
        plan: labels,
        reserved: header,
        selectedDistrict: chosen,
        hot: hotState,
      } = live.current;
      const usable = size.width - live.current.clearRight;
      rects.length = 0;
      if (header) {
        rects.push([0, 0, header.width, header.height]);
      }
      const strong = [...new Set([hotDistrict ?? hotState, chosen])];
      strongRefs.current.forEach((element, index) => {
        if (!element) {
          return;
        }
        const code = strong[index];
        const mark = code ? marks.get(code) : undefined;
        const row = code ? labels.info.get(code) : undefined;
        if (!mark || !row) {
          hide(element);
          return;
        }
        const text = element.lastElementChild as SVGTextElement;
        const words = `${row.name} ${row.value}`;
        if (text.textContent !== words) {
          text.textContent = words;
        }
        const wide = words.length * 7.4 + 6;
        const x = mark.center[0] * view.k + view.x;
        const y = mark.center[1] * view.k + view.y;
        // The words stay inside the view where the place is near an edge.
        const shift = clamp(x, wide / 2 + 4, Math.max(wide / 2 + 4, usable - wide / 2 - 4)) - x;
        text.setAttribute('x', shift.toFixed(1));
        if (x < -20 || x > usable + 20 || y < 0 || y > size.height + 20) {
          hide(element);
          return;
        }
        rects.push([x + shift - wide / 2, y - LEADER - 17, x + shift + wide / 2, y - LEADER + 3]);
        element.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        show(element);
      });
      const all = view.k / scopeK > LABELS_ALL;
      for (const code of labels.order) {
        const element = labelRefs.current.get(code);
        const mark = marks.get(code);
        if (!element) {
          continue;
        }
        if (!mark || strong.includes(code) || (!all && !labels.few.has(code))) {
          hide(element);
          continue;
        }
        const x = mark.center[0] * view.k + view.x;
        const y = mark.center[1] * view.k + view.y;
        let dx = 0;
        let dy = -LEADER;
        if (mark.callout) {
          dx = mark.callout[0] * view.k + view.x - x;
          dy = mark.callout[1] * view.k + view.y - y;
        }
        const words = labels.info.get(code)?.value ?? '';
        const wide = (words.length + (mark.callout ? 3 : 0)) * 6.8 + 6;
        // A label at sea starts at its point; the others stand centered on theirs.
        const left = x + dx - (mark.callout ? 0 : wide / 2);
        const box: Box = [left, y + dy - 15, left + wide, y + dy + 3];
        const outside =
          box[0] < 0 || box[2] > usable || box[1] < 0 || box[3] > size.height || y > size.height;
        if (
          outside ||
          rects.some((r) => box[0] < r[2] && box[2] > r[0] && box[1] < r[3] && box[3] > r[1])
        ) {
          hide(element);
          continue;
        }
        rects.push(box);
        element.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        if (mark.callout) {
          const line = element.children[1] as SVGLineElement;
          const text = element.children[2] as SVGTextElement;
          line.setAttribute('x2', dx.toFixed(1));
          line.setAttribute('y2', dy.toFixed(1));
          text.setAttribute('x', (dx + 4).toFixed(1));
          text.setAttribute('y', (dy + 4).toFixed(1));
        }
        show(element);
      }
    };

    /**
     * One frame of the wheel's zoom: the map goes part of the way to the asked scale, and
     * grows about the point under the pointer. On the way out, the view comes back to the
     * whole country as it reaches the whole-country scale.
     */
    const zoomStep = (elapsed: number): boolean => {
      if (zoomGoal === null) {
        return false;
      }
      const from = Math.log(view.k);
      const share = still ? 1 : 1 - Math.exp(-elapsed / ZOOM_MS);
      let to = from + (zoomGoal - from) * share;
      if (Math.abs(zoomGoal - to) < 0.002) {
        to = zoomGoal;
        zoomGoal = null;
      }
      const next = Math.exp(to);
      const ratio = next / view.k;
      const before = view.k;
      view.x = zoomAnchor[0] - (zoomAnchor[0] - view.x) * ratio;
      view.y = zoomAnchor[1] - (zoomAnchor[1] - view.y) * ratio;
      view.k = next;
      if (ratio < 1 && before <= home.k * 2) {
        const keep = before > home.k ? Math.max(0, (next - home.k) / (before - home.k)) : 0;
        const at = centerOf(view);
        const rest = centerOf(home);
        at.cx = rest.cx + (at.cx - rest.cx) * keep;
        at.cy = rest.cy + (at.cy - rest.cy) * keep;
        place(view, at);
      }
      keepInView();
      return true;
    };

    /** Eases one shape's color and lift; true while it still changes. */
    const ease = (mark: Mark, lit: boolean, elapsed: number): boolean => {
      let changed = false;
      const lift = lit ? 1 : 0;
      if (mark.lift !== lift) {
        const step = still ? 1 : elapsed / HOVER_MS;
        mark.lift = lift ? Math.min(1, mark.lift + step) : Math.max(0, mark.lift - step);
        changed = true;
      }
      const far =
        Math.abs(mark.color[0] - mark.toColor[0]) +
        Math.abs(mark.color[1] - mark.toColor[1]) +
        Math.abs(mark.color[2] - mark.toColor[2]);
      if (far > 0) {
        mark.color =
          still || far < 1.5
            ? [...mark.toColor]
            : mix(mark.color, mark.toColor, 1 - Math.exp(-elapsed / COLOR_MS));
        changed = true;
      }
      if (changed) {
        mark.css = cssOf(mark.color, mark.lift);
      }
      return changed;
    };

    const draw = (now: number) => {
      frame = 0;
      // After a rest the loop starts again: the first step is one frame long, not the whole rest.
      const elapsed = Math.min(40, now - lastFrame);
      lastFrame = now;
      let busy = false;
      if (fly) {
        const t = still ? 1 : Math.min(1, (now - fly.start) / FLY_MS);
        const e = easeInOut(t);
        place(view, {
          k: Math.exp(Math.log(fly.from.k) + (Math.log(fly.to.k) - Math.log(fly.from.k)) * e),
          cx: fly.from.cx + (fly.to.cx - fly.from.cx) * e,
          cy: fly.from.cy + (fly.to.cy - fly.from.cy) * e,
        });
        if (t >= 1) {
          fly = null;
        }
        busy = true;
      }
      busy = zoomStep(elapsed) || busy;

      const { selected: chosenState, selectedDistrict: chosen, hot: hotState } = live.current;
      if (revealFor !== chosenState) {
        revealFor = chosenState;
        reveal = 0;
      }
      if (revealFor && districtsOf.has(revealFor) && reveal < 1) {
        reveal = still ? 1 : Math.min(1, reveal + elapsed / REVEAL_MS);
        busy = true;
      }

      // A press is a drag of the map, and a glide moves the map under a still pointer.
      if (pointer && !down.size && !fly) {
        const under = pick(pointer);
        if (under.state !== hovered) {
          hovered = under.state;
          live.current.onHover(hovered);
        }
        hotDistrict = under.district;
        canvas.style.cursor = under.state ? 'pointer' : live.current.compact ? 'default' : 'grab';
      }

      const byZoom = zoomShow();
      for (const mark of stateMarks) {
        busy = ease(mark, mark.id === hotState && !hotDistrict, elapsed) || busy;
      }
      for (const mark of districtMarks) {
        busy = ease(mark, mark.id === hotDistrict, elapsed) || busy;
      }

      // The picture.
      const { k, x, y } = view;
      const seen: Box = [-x / k, -y / k, (size.width - x) / k, (size.height - y) / k];
      const inSight = (box: Box) =>
        box[0] < seen[2] && box[2] > seen[0] && box[1] < seen[3] && box[3] > seen[1];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = colors.white;
      ctx.lineWidth = 0.9 / k;
      const statesSeen = stateMarks.filter((mark) => inSight(mark.box));
      for (const mark of statesSeen) {
        ctx.fillStyle = mark.css;
        ctx.fill(mark.path);
        ctx.stroke(mark.path);
      }
      let districtsDrawn = false;
      for (const state of statesSeen) {
        const alpha = showOf(state.id, byZoom);
        const inside = alpha > 0.01 ? districtsOf.get(state.id) : undefined;
        if (!inside) {
          continue;
        }
        districtsDrawn = true;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 0.5 / k;
        for (const mark of inside) {
          if (inSight(mark.box)) {
            ctx.fillStyle = mark.css;
            ctx.fill(mark.path);
            ctx.stroke(mark.path);
          }
        }
      }
      ctx.globalAlpha = 1;
      if (districtsDrawn) {
        // The state lines again, over the districts, so a state still reads as one.
        ctx.lineWidth = 1.3 / k;
        for (const mark of statesSeen) {
          ctx.stroke(mark.path);
        }
      }
      // The outlines: the chosen place, and the place under the pointer.
      ctx.strokeStyle = colors.gray[900];
      const outline = (code: string | null, width: number, alpha: number) => {
        const mark = code ? marks.get(code) : undefined;
        if (mark && alpha > 0.01) {
          ctx.globalAlpha = alpha;
          ctx.lineWidth = width / k;
          ctx.stroke(mark.path);
        }
      };
      outline(chosenState, 1.4, chosen ? 0.35 : 0.7);
      outline(chosen, 2, 1);
      if (hotDistrict) {
        outline(hotDistrict, 1.6, marks.get(hotDistrict)?.lift ?? 0);
      } else if (hotState) {
        outline(hotState, 1.6, marks.get(hotState)?.lift ?? 0);
      }
      ctx.globalAlpha = 1;

      placeLabels();
      if (busy) {
        awake = Math.max(awake, 2);
      }
      awake -= 1;
      if (awake > 0) {
        frame = requestAnimationFrame(draw);
      }
    };

    const colorFor = (mark: Mark, chosenState: string | null): Rgb => {
      const row = live.current.plan.info.get(mark.id);
      const color = row ? rgb(mapColor(row.position)) : REST;
      return chosenState && mark.state !== chosenState ? mix(color, FADE, OTHERS_FADE) : color;
    };

    const engine: Engine = {
      wake,
      fit: () => {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) {
          return;
        }
        const { clearRight: right, reserved: header, compact: phone, legend: key } = live.current;
        size.width = width;
        size.height = height;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        room.left = phone ? 12 : 28;
        // The callouts of the small eastern states stand east of the map.
        room.right = width - right - (phone ? 46 : 84);
        room.top = header ? header.height + 28 : 14;
        room.bottom = height - (key ? 58 : 18);
        place(home, fitBox([0, 0, MAP_WIDTH, MAP_HEIGHT], 1));
        engine.flyToScope(true);
      },
      retarget: () => {
        const chosenState = live.current.selected;
        for (const mark of stateMarks) {
          mark.toColor = colorFor(mark, chosenState);
        }
        for (const mark of districtMarks) {
          mark.toColor = colorFor(mark, chosenState);
        }
        wake();
      },
      setDistricts: (shapes) => {
        for (const mark of districtMarks) {
          marks.delete(mark.id);
        }
        districtMarks = [];
        districtsOf.clear();
        for (const shape of shapes) {
          const mark = makeMark(shape, shape.properties.state);
          if (!mark) {
            continue;
          }
          // A district fades in by its alpha, so its color starts where it is going.
          mark.color = colorFor(mark, live.current.selected);
          mark.toColor = [...mark.color];
          mark.css = cssOf(mark.color, 0);
          districtMarks.push(mark);
          marks.set(mark.id, mark);
          districtsOf.set(mark.state, [...(districtsOf.get(mark.state) ?? []), mark]);
        }
        wake();
      },
      flyToScope: (atOnce) => {
        zoomGoal = null;
        const to = scopeView();
        scopeK = to.k;
        if (still || atOnce) {
          fly = null;
          place(view, to);
        } else {
          fly = { from: centerOf(view), to, start: performance.now() };
        }
        if (userMoved) {
          userMoved = false;
          live.current.setMoved(false);
        }
        wake();
      },
      zoomBy: (pixels) => {
        fly = null;
        zoomAnchor = roomCenter();
        zoomGoal = clamp(
          (zoomGoal ?? Math.log(view.k)) - pixels * ZOOM_PER_PIXEL,
          Math.log(home.k),
          Math.log(home.k * ZOOM_MAX)
        );
        markMoved();
        wake();
      },
      dispose: () => cancelAnimationFrame(frame),
    };
    engineRef.current = engine;

    const onMove = (event: PointerEvent) => {
      const at: [number, number] = [event.offsetX, event.offsetY];
      const last = down.get(event.pointerId);
      if (last && !live.current.compact) {
        if (down.size === 2) {
          // A pinch on a touch screen: the map grows about the middle of the two fingers.
          const [other] = [...down.entries()].filter(([id]) => id !== event.pointerId);
          const far = (a: [number, number]) => Math.hypot(a[0] - other[1][0], a[1] - other[1][1]);
          const ratio = clamp(
            far(at) / Math.max(1, far(last)),
            home.k / view.k,
            (home.k * ZOOM_MAX) / view.k
          );
          const mid = [(at[0] + other[1][0]) / 2, (at[1] + other[1][1]) / 2];
          view.x = mid[0] - (mid[0] - view.x) * ratio;
          view.y = mid[1] - (mid[1] - view.y) * ratio;
          view.k *= ratio;
          dragging = true;
        } else if (
          dragging ||
          (pressedAt && Math.hypot(at[0] - pressedAt[0], at[1] - pressedAt[1]) > 4)
        ) {
          dragging = true;
          view.x += at[0] - last[0];
          view.y += at[1] - last[1];
          canvas.style.cursor = 'grabbing';
        }
        if (dragging) {
          keepInView();
          markMoved();
        }
        down.set(event.pointerId, at);
      }
      pointer = at;
      wake();
    };
    const onLeave = () => {
      pointer = null;
      hotDistrict = null;
      if (hovered) {
        hovered = null;
        live.current.onHover(null);
      }
      wake();
    };
    const onDown = (event: PointerEvent) => {
      const at: [number, number] = [event.offsetX, event.offsetY];
      down.set(event.pointerId, at);
      pressedAt = at;
      dragging = false;
      if (!live.current.compact) {
        fly = null;
        zoomGoal = null;
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // A pointer that is already gone: the drag still works inside the canvas.
        }
      }
    };
    const onUp = (event: PointerEvent) => {
      const pressed = down.has(event.pointerId);
      down.delete(event.pointerId);
      if (pressed && !dragging && down.size === 0) {
        // A press that did not move is a choice.
        const under = pick([event.offsetX, event.offsetY]);
        const mark = under.district ? marks.get(under.district) : undefined;
        if (mark && mark.state === live.current.selected) {
          live.current.onSelectDistrict(mark.id);
        } else {
          live.current.onSelect(under.state);
        }
      }
      if (down.size === 0) {
        dragging = false;
        pressedAt = null;
      }
      wake();
    };
    const onCancel = (event: PointerEvent) => {
      down.delete(event.pointerId);
      if (down.size === 0) {
        dragging = false;
        pressedAt = null;
      }
    };
    const onWheel = (event: WheelEvent) => {
      if (live.current.compact) {
        return;
      }
      event.preventDefault();
      fly = null;
      pointer = [event.offsetX, event.offsetY];
      zoomAnchor = pointer;
      const lines = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? size.height : 1;
      let pixels = event.deltaY * lines;
      const wheelDelta = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
      if (event.ctrlKey) {
        pixels *= PINCH_GAIN;
      } else if (wheelDelta !== 0 && wheelDelta % 120 === 0) {
        // A mouse wheel's notch. Some systems send a small step for a slow turn: a notch is a notch.
        pixels = Math.sign(pixels) * Math.max(Math.abs(pixels), 100);
      }
      pixels = clamp(pixels, -ZOOM_STEP_MAX, ZOOM_STEP_MAX);
      zoomGoal = clamp(
        (zoomGoal ?? Math.log(view.k)) - pixels * ZOOM_PER_PIXEL,
        Math.log(home.k),
        Math.log(home.k * ZOOM_MAX)
      );
      markMoved();
      wake();
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('wheel', onWheel);
      engine.dispose();
      engineRef.current = null;
      flown.current = undefined;
    };
  }, [states]);

  useEffect(() => {
    if (districts) {
      engineRef.current?.setDistricts(districts);
    }
  }, [districts, states]);

  // The box's size, and the parts of it the page's header and column cover.
  const reservedHeight = reserved?.height;
  const hasLegend = !!legend;
  useEffect(() => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) {
      return undefined;
    }
    engine.fit();
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => engine.fit());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [clearRight, compact, reservedHeight, hasLegend, states]);

  // Values and the chosen state set where each shape's color is going.
  useEffect(() => {
    engineRef.current?.retarget();
  }, [info, selected, districts, states]);

  // The view follows the chosen state, and goes back out without one.
  // A new engine opens on the place at once; after that, a change glides.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || flown.current === selected) {
      return;
    }
    const atOnce = flown.current === undefined;
    flown.current = selected;
    engine.flyToScope(atOnce);
  }, [selected, states]);

  useEffect(() => {
    engineRef.current?.wake();
  }, [hot, plan, selectedDistrict]);

  const leaderText = {
    fontWeight: 600,
    fill: colors.gray[900],
    paintOrder: 'stroke',
    stroke: 'rgba(255, 255, 255, 0.92)',
    strokeLinejoin: 'round',
    fontVariantNumeric: 'tabular-nums',
  } as const;
  const edge = compact ? spacing.lg : spacing.xl;

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="A map of the United States. Each state is as dark as its value. The list of states after it gives the same values."
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          cursor: compact ? 'default' : 'grab',
          touchAction: compact ? 'pan-y' : 'none',
        }}
        data-testid="place-map"
      />
      <svg
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        {scopeRows.map((row) => {
          const atSea = CALLOUT_STATES.includes(row.code);
          return (
            <g
              key={row.code}
              ref={(element) => {
                if (element) {
                  labelRefs.current.set(row.code, element);
                } else {
                  labelRefs.current.delete(row.code);
                }
              }}
              style={{ opacity: 0, transition: 'opacity 160ms ease-out' }}
            >
              <circle r={1.8} fill={colors.gray[900]} />
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={-LEADER + 3}
                stroke={colors.gray[900]}
                strokeOpacity={0.55}
                strokeWidth={1}
              />
              <text
                x={0}
                y={-LEADER}
                textAnchor={atSea ? 'start' : 'middle'}
                style={{ ...leaderText, fontSize: 11, strokeWidth: 3 }}
              >
                {atSea ? `${row.code} ${row.value}` : row.value}
              </text>
            </g>
          );
        })}
        {[0, 1].map((index) => (
          // The place under the pointer, and the chosen district: the name with the value.
          <g
            key={index}
            ref={(element) => {
              strongRefs.current[index] = element;
            }}
            style={{ opacity: 0, transition: 'opacity 120ms ease-out' }}
          >
            <circle r={2.2} fill={colors.gray[900]} />
            <line
              x1={0}
              y1={0}
              x2={0}
              y2={-LEADER + 3}
              stroke={colors.gray[900]}
              strokeOpacity={0.9}
              strokeWidth={1}
            />
            <text
              x={0}
              y={-LEADER}
              textAnchor="middle"
              style={{ ...leaderText, fontSize: 12.5, fontWeight: 700, strokeWidth: 4 }}
            />
          </g>
        ))}
      </svg>

      {legend && (
        <div
          role="note"
          aria-label={`Color scale: light at ${legend.low} or less, dark at ${legend.high} or more`}
          style={{
            position: 'absolute',
            left: edge,
            bottom: compact ? spacing.sm : spacing.lg,
            display: 'flex',
            alignItems: 'center',
            gap: spacing.sm,
            padding: '6px 12px',
            borderRadius: 999,
            background: `${colors.white}D9`,
            border: `1px solid ${colors.border.light}`,
            color: colors.gray[700],
            fontSize: typography.fontSize.xs,
            fontVariantNumeric: 'tabular-nums',
            pointerEvents: 'none',
          }}
        >
          <span>≤ {legend.low}</span>
          <span
            aria-hidden
            style={{
              width: compact ? 96 : 132,
              height: 8,
              borderRadius: 4,
              background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(mapColor).join(', ')})`,
            }}
          />
          <span>≥ {legend.high}</span>
        </div>
      )}

      {!compact && (
        <div
          role="group"
          aria-label="Map view"
          style={{
            position: 'absolute',
            right: clearRight + 20,
            bottom: spacing.lg,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: spacing.radius.container,
            background: `${colors.white}E6`,
            border: `1px solid ${colors.border.light}`,
            overflow: 'hidden',
          }}
        >
          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom in"
            style={controlButton}
            onClick={() => engineRef.current?.zoomBy(-BUTTON_STEP)}
          >
            <IconPlus size={16} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom out"
            style={{ ...controlButton, borderTop: `1px solid ${colors.border.light}` }}
            onClick={() => engineRef.current?.zoomBy(BUTTON_STEP)}
          >
            <IconMinus size={16} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Reset the view"
            title="Reset the view"
            disabled={!moved}
            style={{
              ...controlButton,
              borderTop: `1px solid ${colors.border.light}`,
              opacity: moved ? 1 : 0.35,
              cursor: moved ? 'pointer' : 'default',
            }}
            onClick={() => engineRef.current?.flyToScope()}
          >
            <IconFocusCentered size={16} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
