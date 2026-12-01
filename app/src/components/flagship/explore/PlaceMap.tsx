import { useEffect, useMemo, useRef, useState } from 'react';
import { IconFocusCentered, IconHandFinger, IconMouse, IconRotate3d } from '@tabler/icons-react';
import { geoAlbersUsa, geoPath, type GeoProjection } from 'd3-geo';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
  /** Pixels on the right that the page's column covers; the country keeps clear of them. */
  clearRight: number;
  /** The box at the top left that the page's header covers: labels keep out of it. */
  reserved?: { width: number; height: number };
  /** A phone: the map does not turn or zoom, so the page can scroll, and few labels show. */
  compact: boolean;
  onHover: (code: string | null) => void;
  onSelect: (code: string | null) => void;
  onSelectDistrict: (id: string) => void;
}

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 620;
const GLIDE_MS = 1100;
const HOME_TARGET = new THREE.Vector3(0, 6, 0);
/** The opening view: almost from above, so the country reads as a flat map. A drag tilts it. */
const HOME_TILT = 0.16;
const HOME_TURN = 0;
const HOME_DISTANCE = 1400;
/** Half of the width and of the height the opening view must hold, in the map's units. */
const HOME_HALF_WIDTH = 590;
const HOME_HALF_HEIGHT = 372;
const HOME_OFFSET = new THREE.Vector3(
  Math.sin(HOME_TILT) * Math.sin(HOME_TURN),
  -Math.sin(HOME_TILT) * Math.cos(HOME_TURN),
  Math.cos(HOME_TILT)
).multiplyScalar(HOME_DISTANCE);
const MIN_DISTANCE = 240;
const MAX_DISTANCE = 2600;
/**
 * The wheel's zoom. One notch of a mouse wheel is about 100 pixels: at this rate a notch
 * changes the distance by 26%, so four or five notches go from the country to one state.
 */
const ZOOM_PER_PIXEL = 0.003;
/** A pinch on a trackpad sends small steps; this makes a full pinch equal to about five notches. */
const PINCH_GAIN = 6;
/** The most one wheel event can ask for, so a fast flick does not throw the camera. */
const ZOOM_STEP_MAX = 240;
/** The camera closes this share of the way to the asked distance about every 90 ms. */
const ZOOM_MS = 90;
const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const HOVER_MS = 160;
const COLOR_MS = 140;
const REVEAL_MS = 260;
/** Districts fade in between these zooms, as multiples of the opening view. */
const DISTRICTS_FROM = 1.9;
const DISTRICTS_FULL = 2.7;
/** Past this zoom from the view of the country or of the chosen state, every label that has room shows. */
const LABELS_ALL = 1.5;
/** How much brighter the place under the pointer is. */
const LIT = 0.16;
/**
 * Once a place is chosen, the others keep to the light end of the scale, and fade a little
 * more. A dark teal mixed with a pale color turns grey; the light end of the scale does not.
 */
const OTHERS_SCALE = 0.3;
const OTHERS_FADE = 0.3;
/** A label stands this many pixels above its place, on a thin line. */
const LEADER = 18;
/** Small eastern states: their labels stand out at sea, in a column. */
const CALLOUT_STATES = ['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC'];
const CALLOUT_X = MAP_WIDTH / 2 + 8;
const CALLOUT_GAP = 22;
const REST_COLOR = new THREE.Color(colors.gray[200]);
/** The faded places go to a pale teal, not to grey, so a dark state keeps its hue. */
const FADE_COLOR = new THREE.Color(colors.primary[50]);
const GROUND = colors.gray[100];

/** One polygon of a place: its outer ring, its holes, and the box around it. */
interface Footprint {
  outer: THREE.Vector2[];
  holes: THREE.Vector2[][];
  box: [number, number, number, number];
}

/** The shapes of one level, in one mesh, with their border lines: one draw call each. */
interface Layer {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  color: THREE.BufferAttribute;
}

/** One state or district on the map. */
interface Mark {
  id: string;
  /** The state's code; a state's own for a state. */
  state: string;
  layer: Layer;
  /** The place's vertices in its layer's mesh. */
  start: number;
  count: number;
  color: THREE.Color;
  toColor: THREE.Color;
  /** 0 to 1: how far the place has brightened under the pointer. */
  lift: number;
  /** The middle of the place on the ground, and its larger side. */
  center: THREE.Vector3;
  size: number;
  /** The place's outlines on the ground, for the pointer: no triangle is tested. */
  footprint: Footprint[];
  /** Where the label of a small eastern state stands, out at sea. */
  callout?: THREE.Vector3;
}

function inRing(ring: THREE.Vector2[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function inFootprint(footprint: Footprint[], x: number, y: number): boolean {
  return footprint.some(
    ({ outer, holes, box }) =>
      x >= box[0] &&
      x <= box[2] &&
      y >= box[1] &&
      y <= box[3] &&
      inRing(outer, x, y) &&
      !holes.some((hole) => inRing(hole, x, y))
  );
}

/** A shape's polygons on the map's ground, as three.js outlines and as rings for the pointer. */
function cut(shape: MapShape | DistrictShape, projection: GeoProjection) {
  const { geometry } = shape;
  const polygons =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];
  const outlines: THREE.Shape[] = [];
  const footprint: Footprint[] = [];
  for (const rings of polygons) {
    const points = (ring: number[][]) =>
      ring
        .map((point) => projection(point as [number, number]))
        .filter((point): point is [number, number] => !!point)
        .map(([x, y]) => new THREE.Vector2(x - MAP_WIDTH / 2, MAP_HEIGHT / 2 - y));
    const outer = points(rings[0]);
    if (outer.length < 3) {
      continue;
    }
    const outline = new THREE.Shape(outer);
    const holes: THREE.Vector2[][] = [];
    for (const hole of rings.slice(1)) {
      const inner = points(hole);
      if (inner.length >= 3) {
        outline.holes.push(new THREE.Path(inner));
        holes.push(inner);
      }
    }
    outlines.push(outline);
    const xs = outer.map((point) => point.x);
    const ys = outer.map((point) => point.y);
    footprint.push({
      outer,
      holes,
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    });
  }
  return { outlines, footprint };
}

/** The rings of some footprints as line segments. */
function segments(footprints: Footprint[]): THREE.BufferGeometry {
  const points: number[] = [];
  for (const { outer, holes } of footprints) {
    for (const ring of [outer, ...holes]) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        points.push(a.x, a.y, 0, b.x, b.y, 0);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return geometry;
}

/**
 * The shapes of one level as one flat mesh and one set of border lines.
 * Every layer lies on the ground: the draw order, not the depth, puts
 * the districts over the states and the lines over both.
 */
function buildLayer(
  shapes: (MapShape | DistrictShape)[],
  stateOf: (shape: MapShape | DistrictShape) => string,
  projection: GeoProjection,
  options: { order: number; seeThrough: boolean }
): { layer: Layer; marks: Mark[] } {
  const path = geoPath(projection);
  const flats: THREE.BufferGeometry[] = [];
  const pending: Omit<Mark, 'layer'>[] = [];
  let total = 0;
  for (const shape of shapes) {
    const { outlines, footprint } = cut(shape, projection);
    if (!outlines.length) {
      continue;
    }
    const flat = new THREE.ShapeGeometry(outlines).toNonIndexed();
    const count = flat.getAttribute('position').count;
    flats.push(flat);
    const [[x0, y0], [x1, y1]] = path.bounds(shape);
    const [cx, cy] = path.centroid(shape);
    pending.push({
      id: shape.properties.id,
      state: stateOf(shape),
      start: total,
      count,
      color: REST_COLOR.clone(),
      toColor: REST_COLOR.clone(),
      lift: 0,
      center: new THREE.Vector3(cx - MAP_WIDTH / 2, MAP_HEIGHT / 2 - cy, 0),
      size: Math.max(x1 - x0, y1 - y0),
      footprint,
    });
    total += count;
  }
  const positions = new Float32Array(total * 3);
  let offset = 0;
  for (const flat of flats) {
    const position = flat.getAttribute('position').array;
    positions.set(position, offset * 3);
    offset += position.length / 3;
    flat.dispose();
  }
  const merged = new THREE.BufferGeometry();
  const color = new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(
    THREE.DynamicDrawUsage
  );
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('color', color);
  // The color is the value: no light changes it, so the map and its legend agree.
  const mesh = new THREE.Mesh(
    merged,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: options.seeThrough,
      opacity: options.seeThrough ? 0 : 1,
      depthTest: false,
      depthWrite: false,
    })
  );
  mesh.renderOrder = options.order;
  mesh.visible = !options.seeThrough;
  const lines = new THREE.LineSegments(
    segments(pending.flatMap((mark) => mark.footprint)),
    new THREE.LineBasicMaterial({
      color: colors.white,
      transparent: true,
      opacity: options.seeThrough ? 0 : 0.95,
      depthTest: false,
      depthWrite: false,
    })
  );
  lines.renderOrder = options.order + 0.5;
  lines.visible = !options.seeThrough;
  const layer: Layer = { mesh, lines, color };
  return { layer, marks: pending.map((mark) => ({ ...mark, layer })) };
}

const shade = new THREE.Color();
/** Writes a place's color into its layer. Brighter, not whiter: white would turn a dark teal grey. */
function paint(mark: Mark) {
  shade.copy(mark.color).multiplyScalar(1 + LIT * mark.lift);
  const array = mark.layer.color.array as Float32Array;
  for (let i = mark.start; i < mark.start + mark.count; i++) {
    array[i * 3] = shade.r;
    array[i * 3 + 1] = shade.g;
    array[i * 3 + 2] = shade.b;
  }
  mark.layer.color.needsUpdate = true;
}

interface LabelPlan {
  /** The order in which labels claim room: the highest and the lowest come first. */
  order: string[];
  /** The labels that show before a zoom: a few from each end. */
  few: Set<string>;
  /** Each row by its code, for the label under the pointer. */
  info: Map<string, MapRow>;
}

interface Stage {
  /** Frames left to draw; the loop stops at zero. */
  awake: number;
  wake: () => void;
  fit: () => void;
  /** Sets where each place's color is going. */
  retarget: () => void;
  setDistricts: (shapes: DistrictShape[]) => void;
  /** Moves the camera to the chosen state, or to the country: a glide, or at once. */
  flyToScope: (options?: { atOnce?: boolean; home?: boolean }) => void;
  dispose: () => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

const hintPart = { display: 'inline-flex', alignItems: 'center', gap: 4 } as const;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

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

/**
 * The Explore page's map: the country flat on a table, each state as
 * dark as its value, seen almost from above. A drag turns and tilts it
 * and the wheel zooms to the point under the pointer. The camera glides
 * to a chosen state, which shows its districts; a zoom shows every
 * district. The page's skyline lists the same values for keyboards and
 * screen readers, and stands in where the browser has no WebGL.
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
  const stageRef = useRef<Stage | null>(null);
  const labelRefs = useRef(new Map<string, SVGGElement>());
  const strongRefs = useRef<(SVGGElement | null)[]>([null, null]);
  /** The place the camera last went to; undefined before a stage's first move. */
  const flown = useRef<string | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  /** True after the first turn, zoom or tap: the hint has done its work. */
  const [touched, setTouched] = useState(false);
  /** True after the user's own turn or zoom: the reset button works. */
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
    onHover,
    onSelect,
    onSelectDistrict,
    setTouched,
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
    onHover,
    onSelect,
    onSelectDistrict,
    setTouched,
    setMoved,
  };

  // The stage: built once for the state shapes, driven through refs after
  // that, so a hover or a new measure never rebuilds the scene.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return undefined;
    }
    // The border lines are one pixel wide: the full pixel ratio keeps them sharp.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NoToneMapping;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(GROUND, 2600, 5600);
    const camera = new THREE.PerspectiveCamera(27, 1, 10, 6000);
    camera.up.set(0, 0, 1);

    const projection = geoAlbersUsa().fitSize([MAP_WIDTH, MAP_HEIGHT], {
      type: 'FeatureCollection',
      features: states,
    });
    const built = buildLayer(states, (shape) => shape.properties.id, projection, {
      order: 0,
      seeThrough: false,
    });
    scene.add(built.layer.mesh, built.layer.lines);
    const stateMarks = built.marks;
    const marks = new Map(stateMarks.map((mark) => [mark.id, mark]));
    let districtMarks: Mark[] = [];
    /** Each state's districts, with the layer that draws them. */
    const districtsOf = new Map<string, { layer: Layer; marks: Mark[] }>();
    for (const mark of stateMarks) {
      paint(mark);
    }
    // The callouts stand in a column east of the coast, north to south.
    let calloutY = Infinity;
    for (const mark of CALLOUT_STATES.map((code) => marks.get(code))
      .filter((mark): mark is Mark => !!mark)
      .sort((a, b) => b.center.y - a.center.y)) {
      calloutY = Math.min(mark.center.y + 30, calloutY - CALLOUT_GAP);
      mark.callout = new THREE.Vector3(CALLOUT_X, calloutY, 0);
    }

    // The outlines of the chosen state, the chosen district and the place under the pointer.
    const outlineGeometry = new Map<string, THREE.BufferGeometry>();
    const makeOutline = (opacity: number) => {
      const line = new THREE.LineSegments(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({
          color: colors.gray[900],
          transparent: true,
          opacity,
          depthTest: false,
          depthWrite: false,
        })
      );
      line.renderOrder = 5;
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      return line;
    };
    const outlines = { state: makeOutline(0.7), district: makeOutline(1), hot: makeOutline(1) };
    const outline = (line: THREE.LineSegments, code: string | null) => {
      const mark = code ? marks.get(code) : undefined;
      line.visible = !!mark;
      if (!mark) {
        return;
      }
      let geometry = outlineGeometry.get(mark.id);
      if (!geometry) {
        geometry = segments(mark.footprint);
        outlineGeometry.set(mark.id, geometry);
      }
      line.geometry = geometry;
    };

    const controls = new OrbitControls(camera, canvas);
    Object.assign(controls, {
      enableDamping: true,
      dampingFactor: 0.09,
      enablePan: false,
      rotateSpeed: 0.5,
      minDistance: MIN_DISTANCE,
      maxDistance: MAX_DISTANCE,
      minPolarAngle: 0.15,
      maxPolarAngle: 1.3,
    });
    controls.target.copy(HOME_TARGET);
    camera.position.copy(HOME_TARGET).add(HOME_OFFSET);

    const still = prefersReducedMotion();
    let glide: {
      from: { target: THREE.Vector3; position: THREE.Vector3 };
      to: { target: THREE.Vector3; position: THREE.Vector3 };
      start: number;
    } | null = null;
    /** The distance the wheel asked for, as a logarithm; null when the wheel is at rest. */
    let zoomGoal: number | null = null;
    let zoomOn = true;
    const anchor = new THREE.Vector3();
    const shift = new THREE.Vector3();
    /** The distance of the view last flown to: the labels count the zoom from it. */
    let scopeDistance = HOME_DISTANCE;
    /** 0 to 1: how far the chosen state's districts have faded in. */
    let reveal = 0;
    let revealFor: string | null = null;
    let frame = 0;
    let drawing = false;
    let lastFrame = 0;
    /** The state and the district the pointer is over, as last told to the page. */
    let hovered: string | null = null;
    let hotDistrict: string | null = null;
    /** The pointer over the canvas, in the canvas's own pixels; null when it is elsewhere. */
    let pointer: [number, number] | null = null;
    let pressedAt: [number, number] | null = null;
    let userMoved = false;
    /** The canvas's size on the page, kept from the last fit, so no frame measures the layout. */
    const size = { width: 1, height: 1, usable: 1 };
    const raycaster = new THREE.Raycaster();
    const point = new THREE.Vector2();
    const projected = new THREE.Vector3();
    const ground = new THREE.Vector3();

    const markMoved = () => {
      if (!userMoved) {
        userMoved = true;
        live.current.setMoved(true);
      }
    };
    const distance = () => camera.position.distanceTo(controls.target);
    /**
     * How visible a state's districts are. With a state chosen, only that state shows its
     * districts; with none, a zoom shows the districts of every state.
     */
    const zoomShow = () =>
      live.current.selected
        ? 0
        : THREE.MathUtils.clamp(
            (HOME_DISTANCE / distance() - DISTRICTS_FROM) / (DISTRICTS_FULL - DISTRICTS_FROM),
            0,
            1
          );
    const showOf = (state: string, byZoom: number) =>
      Math.max(byZoom, state === revealFor ? reveal : 0);

    /** The state and the district under a point of the canvas. The map is flat: the ray meets the ground once. */
    const pick = ([x, y]: [number, number]) => {
      point.set((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1);
      raycaster.setFromCamera(point, camera);
      if (!raycaster.ray.intersectPlane(GROUND_PLANE, ground)) {
        return { state: null, district: null };
      }
      const state = stateMarks.find((mark) => inFootprint(mark.footprint, ground.x, ground.y));
      let district: Mark | undefined;
      if (state && showOf(state.id, zoomShow()) > 0.5) {
        district = districtsOf
          .get(state.id)
          ?.marks.find((mark) => inFootprint(mark.footprint, ground.x, ground.y));
      }
      return { state: state?.id ?? null, district: district?.id ?? null };
    };

    const rects: [number, number, number, number][] = [];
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
    /** A point of the map in the canvas's pixels; false where it is behind the camera. */
    const toScreen = (at: THREE.Vector3, out: { x: number; y: number }): boolean => {
      projected.copy(at).project(camera);
      out.x = ((projected.x + 1) / 2) * size.width;
      out.y = ((1 - projected.y) / 2) * size.height;
      return projected.z <= 1;
    };
    const spot = { x: 0, y: 0 };
    const sea = { x: 0, y: 0 };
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
        if (!mark || !row || !toScreen(mark.center, spot)) {
          hide(element);
          return;
        }
        const text = element.lastElementChild as SVGTextElement;
        const words = `${row.name} ${row.value}`;
        if (text.textContent !== words) {
          text.textContent = words;
        }
        const wide = words.length * 7.4 + 6;
        const { x, y } = spot;
        if (x < -20 || x > size.usable + 20 || y < 0 || y > size.height + 20) {
          hide(element);
          return;
        }
        // The words stay inside the view where the place is near an edge.
        const nudge =
          THREE.MathUtils.clamp(
            x,
            wide / 2 + 4,
            Math.max(wide / 2 + 4, size.usable - wide / 2 - 4)
          ) - x;
        text.setAttribute('x', nudge.toFixed(1));
        rects.push([x + nudge - wide / 2, y - LEADER - 17, x + nudge + wide / 2, y - LEADER + 3]);
        element.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        show(element);
      });
      const all = scopeDistance / distance() > LABELS_ALL;
      for (const code of labels.order) {
        const element = labelRefs.current.get(code);
        const mark = marks.get(code);
        if (!element) {
          continue;
        }
        if (
          !mark ||
          strong.includes(code) ||
          (!all && !labels.few.has(code)) ||
          !toScreen(mark.center, spot)
        ) {
          hide(element);
          continue;
        }
        const { x, y } = spot;
        let dx = 0;
        let dy = -LEADER;
        if (mark.callout) {
          toScreen(mark.callout, sea);
          dx = sea.x - x;
          dy = sea.y - y;
        }
        const words = labels.info.get(code)?.value ?? '';
        const wide = (words.length + (mark.callout ? 3 : 0)) * 6.8 + 6;
        // A label at sea starts at its point; the others stand centered on theirs.
        const left = x + dx - (mark.callout ? 0 : wide / 2);
        const box: [number, number, number, number] = [left, y + dy - 15, left + wide, y + dy + 3];
        const outside =
          box[0] < 0 ||
          box[2] > size.usable ||
          box[1] < 0 ||
          box[3] > size.height ||
          y > size.height;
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
     * One frame of the wheel's zoom: the camera goes part of the way to the asked distance.
     * Inward, the country grows about the point under the pointer. Outward, the view comes
     * back to the opening view's center as it reaches the opening distance.
     */
    const zoomStep = (elapsed: number) => {
      if (zoomGoal === null) {
        return;
      }
      const now = distance();
      const from = Math.log(now);
      const share = still ? 1 : 1 - Math.exp(-elapsed / ZOOM_MS);
      let to = from + (zoomGoal - from) * share;
      if (Math.abs(zoomGoal - to) < 0.002) {
        to = zoomGoal;
        zoomGoal = null;
      }
      const next = Math.exp(to);
      const scale = next / now;
      anchor.copy(controls.target);
      if (scale < 1 && pointer) {
        point.set((pointer[0] / size.width) * 2 - 1, -(pointer[1] / size.height) * 2 + 1);
        raycaster.setFromCamera(point, camera);
        if (raycaster.ray.intersectPlane(GROUND_PLANE, anchor)) {
          anchor.x = THREE.MathUtils.clamp(anchor.x, -MAP_WIDTH / 2, MAP_WIDTH / 2);
          anchor.y = THREE.MathUtils.clamp(anchor.y, -MAP_HEIGHT / 2, MAP_HEIGHT / 2);
        } else {
          anchor.copy(controls.target);
        }
      }
      controls.target.sub(anchor).multiplyScalar(scale).add(anchor);
      camera.position.sub(anchor).multiplyScalar(scale).add(anchor);
      if (scale > 1) {
        const keep =
          now < HOME_DISTANCE ? Math.max(0, (HOME_DISTANCE - next) / (HOME_DISTANCE - now)) : 0.8;
        shift
          .copy(controls.target)
          .sub(HOME_TARGET)
          .multiplyScalar(keep - 1);
        controls.target.add(shift);
        camera.position.add(shift);
      }
      stage.awake = Math.max(stage.awake, 2);
    };

    /** Eases one place's color and its brightness under the pointer; true while it changes. */
    const ease = (mark: Mark, lit: boolean, elapsed: number): boolean => {
      let changed = false;
      const lift = lit ? 1 : 0;
      if (mark.lift !== lift) {
        const step = still ? 1 : elapsed / HOVER_MS;
        mark.lift = lift ? Math.min(1, mark.lift + step) : Math.max(0, mark.lift - step);
        changed = true;
      }
      if (!mark.color.equals(mark.toColor)) {
        const far =
          Math.abs(mark.color.r - mark.toColor.r) +
          Math.abs(mark.color.g - mark.toColor.g) +
          Math.abs(mark.color.b - mark.toColor.b);
        if (still || far < 0.004) {
          mark.color.copy(mark.toColor);
        } else {
          mark.color.lerp(mark.toColor, 1 - Math.exp(-elapsed / COLOR_MS));
        }
        changed = true;
      }
      if (changed) {
        paint(mark);
      }
      return changed;
    };

    const draw = (now: number) => {
      frame = 0;
      // The camera says that it moved from inside this frame. That must not ask for a second frame.
      drawing = true;
      // After a rest the loop starts again: the first step is one frame long, not the whole rest.
      const elapsed = Math.min(40, now - lastFrame);
      lastFrame = now;
      if (glide) {
        const t = Math.min(1, (now - glide.start) / GLIDE_MS);
        controls.target.lerpVectors(glide.from.target, glide.to.target, easeInOut(t));
        camera.position.lerpVectors(glide.from.position, glide.to.position, easeInOut(t));
        if (t >= 1) {
          glide = null;
        }
        stage.awake = Math.max(stage.awake, 2);
      }
      zoomStep(elapsed);
      // True while the camera still moves: a turn, a zoom, or the damping after one.
      if (controls.update()) {
        stage.awake = Math.max(stage.awake, 2);
      }

      const { selected: chosenState, selectedDistrict: chosen, hot: hotState } = live.current;
      if (revealFor !== chosenState) {
        revealFor = chosenState;
        reveal = 0;
      }
      if (revealFor && districtsOf.has(revealFor) && reveal < 1) {
        reveal = still ? 1 : Math.min(1, reveal + elapsed / REVEAL_MS);
        stage.awake = Math.max(stage.awake, 2);
      }

      // A press is a turn of the map, and a glide moves the country under a still pointer.
      if (pointer && !pressedAt && !glide) {
        const under = pick(pointer);
        if (under.state !== hovered) {
          hovered = under.state;
          live.current.onHover(hovered);
          canvas.style.cursor = hovered ? 'pointer' : 'grab';
        }
        hotDistrict = under.district;
      }

      let changing = false;
      for (const mark of stateMarks) {
        changing = ease(mark, mark.id === hotState && !hotDistrict, elapsed) || changing;
      }
      for (const mark of districtMarks) {
        changing = ease(mark, mark.id === hotDistrict, elapsed) || changing;
      }
      if (changing) {
        stage.awake = Math.max(stage.awake, 2);
      }

      const byZoom = zoomShow();
      for (const [state, { layer }] of districtsOf) {
        const alpha = showOf(state, byZoom);
        layer.mesh.visible = alpha > 0.01;
        layer.lines.visible = alpha > 0.01;
        layer.mesh.material.opacity = alpha;
        layer.lines.material.opacity = alpha * 0.6;
      }
      outline(outlines.state, chosenState);
      outlines.state.material.opacity = chosen ? 0.35 : 0.7;
      outline(outlines.district, chosen);
      const lit = hotDistrict ?? hotState;
      outline(outlines.hot, lit);
      outlines.hot.material.opacity = (lit && marks.get(lit)?.lift) || 0;

      renderer.render(scene, camera);
      placeLabels();
      drawing = false;
      stage.awake -= 1;
      if (stage.awake > 0) {
        frame = requestAnimationFrame(draw);
      }
    };

    const colorFor = (mark: Mark, chosenState: string | null): THREE.Color => {
      const row = live.current.plan.info.get(mark.id);
      const other = !!chosenState && mark.state !== chosenState;
      const color = row
        ? new THREE.Color(mapColor(row.position * (other ? OTHERS_SCALE : 1)))
        : REST_COLOR.clone();
      return other ? color.lerp(FADE_COLOR, OTHERS_FADE) : color;
    };

    const flyTo = (target: THREE.Vector3, offset: THREE.Vector3, atOnce?: boolean) => {
      zoomGoal = null;
      const to = { target: target.clone(), position: target.clone().add(offset) };
      if (still || atOnce) {
        glide = null;
        controls.target.copy(to.target);
        camera.position.copy(to.position);
      } else {
        glide = {
          from: { target: controls.target.clone(), position: camera.position.clone() },
          to,
          start: performance.now(),
        };
      }
      stage.wake();
    };

    const stage: Stage = {
      awake: 0,
      // A few frames: the loop keeps itself awake while anything still moves.
      wake: () => {
        stage.awake = Math.max(stage.awake, 3);
        if (!frame && !drawing) {
          frame = requestAnimationFrame(draw);
        }
      },
      fit: () => {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) {
          return;
        }
        const { clearRight: right, compact: phone, reserved: header } = live.current;
        size.width = width;
        size.height = height;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        // Shift the country left of the page's column, and down from under the page's header.
        // On a phone it moves up, clear of the legend.
        camera.setViewOffset(
          width,
          height,
          right / 2,
          header ? -header.height * 0.3 : phone ? height * 0.07 : 0,
          width,
          height
        );
        // The view is as wide and as tall as the country needs, whatever the shape of the box.
        const aspect = Math.max(0.5, (width - right) / height);
        const clear = header ? (height - header.height * 0.6) / height : 1;
        const half = Math.max(HOME_HALF_WIDTH / aspect, HOME_HALF_HEIGHT / clear);
        camera.fov = THREE.MathUtils.clamp(
          THREE.MathUtils.radToDeg(2 * Math.atan(half / HOME_DISTANCE)),
          16,
          62
        );
        size.usable = width - right;
        camera.updateProjectionMatrix();
        controls.enableRotate = !phone;
        // The wheel's zoom is this component's own; the controls keep the two-finger pinch on a touch screen.
        controls.enableZoom = !phone;
        zoomOn = !phone;
        stage.wake();
      },
      retarget: () => {
        const chosenState = live.current.selected;
        for (const mark of stateMarks) {
          mark.toColor = colorFor(mark, chosenState);
        }
        for (const mark of districtMarks) {
          mark.toColor = colorFor(mark, chosenState);
        }
        stage.wake();
      },
      setDistricts: (shapes) => {
        for (const [, { layer }] of districtsOf) {
          scene.remove(layer.mesh, layer.lines);
          layer.mesh.geometry.dispose();
          layer.mesh.material.dispose();
          layer.lines.geometry.dispose();
          layer.lines.material.dispose();
        }
        for (const mark of districtMarks) {
          marks.delete(mark.id);
        }
        districtsOf.clear();
        districtMarks = [];
        const byState = new Map<string, DistrictShape[]>();
        for (const shape of shapes) {
          byState.set(shape.properties.state, [
            ...(byState.get(shape.properties.state) ?? []),
            shape,
          ]);
        }
        for (const [state, inside] of byState) {
          const next = buildLayer(
            inside,
            (shape) => (shape as DistrictShape).properties.state,
            projection,
            { order: 1, seeThrough: true }
          );
          scene.add(next.layer.mesh, next.layer.lines);
          districtsOf.set(state, next);
          for (const mark of next.marks) {
            // A district fades in by its layer, so its color starts where it is going.
            mark.color = colorFor(mark, live.current.selected);
            mark.toColor = mark.color.clone();
            paint(mark);
            marks.set(mark.id, mark);
            districtMarks.push(mark);
          }
        }
        stage.wake();
      },
      flyToScope: ({ atOnce, home } = {}) => {
        const chosen = live.current.selected ? marks.get(live.current.selected) : undefined;
        if (chosen) {
          // Near enough that the state fills most of the view, from the direction the camera has now.
          const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
          const reach = (chosen.size * 0.62) / (tan * Math.min(1, size.usable / size.height));
          scopeDistance = THREE.MathUtils.clamp(reach, MIN_DISTANCE + 10, HOME_DISTANCE * 0.8);
          const direction = home
            ? HOME_OFFSET.clone().normalize()
            : camera.position.clone().sub(controls.target).normalize();
          flyTo(chosen.center, direction.multiplyScalar(scopeDistance), atOnce);
        } else {
          scopeDistance = HOME_DISTANCE;
          flyTo(HOME_TARGET, HOME_OFFSET, atOnce);
        }
        if (userMoved) {
          userMoved = false;
          live.current.setMoved(false);
        }
      },
      dispose: () => {
        cancelAnimationFrame(frame);
        controls.dispose();
        for (const { mesh, lines } of [
          built.layer,
          ...[...districtsOf.values()].map((entry) => entry.layer),
        ]) {
          mesh.geometry.dispose();
          mesh.material.dispose();
          lines.geometry.dispose();
          lines.material.dispose();
        }
        for (const geometry of outlineGeometry.values()) {
          geometry.dispose();
        }
        for (const line of Object.values(outlines)) {
          line.material.dispose();
        }
        renderer.dispose();
      },
    };
    stageRef.current = stage;

    const onMove = (event: PointerEvent) => {
      pointer = [event.offsetX, event.offsetY];
      if (pressedAt && Math.hypot(event.clientX - pressedAt[0], event.clientY - pressedAt[1]) > 5) {
        markMoved();
      }
      stage.wake();
    };
    const onLeave = () => {
      pointer = null;
      hotDistrict = null;
      if (hovered) {
        hovered = null;
        live.current.onHover(null);
      }
      stage.wake();
    };
    const onDown = (event: PointerEvent) => {
      pressedAt = [event.clientX, event.clientY];
      glide = null;
      zoomGoal = null;
      live.current.setTouched(true);
    };
    const onWheel = (event: WheelEvent) => {
      live.current.setTouched(true);
      if (!zoomOn) {
        return;
      }
      // The controls' own wheel zoom moves in steps, with no ease: this one takes its place.
      event.preventDefault();
      event.stopImmediatePropagation();
      glide = null;
      pointer = [event.offsetX, event.offsetY];
      const lines = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? size.height : 1;
      let pixels = event.deltaY * lines;
      const wheelDelta = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
      if (event.ctrlKey) {
        pixels *= PINCH_GAIN;
      } else if (wheelDelta !== 0 && wheelDelta % 120 === 0) {
        // A mouse wheel's notch. Some systems send a small step for a slow turn: a notch is a notch.
        pixels = Math.sign(pixels) * Math.max(Math.abs(pixels), 100);
      }
      pixels = THREE.MathUtils.clamp(pixels, -ZOOM_STEP_MAX, ZOOM_STEP_MAX);
      zoomGoal = THREE.MathUtils.clamp(
        (zoomGoal ?? Math.log(distance())) + pixels * ZOOM_PER_PIXEL,
        Math.log(MIN_DISTANCE),
        Math.log(MAX_DISTANCE)
      );
      markMoved();
      stage.wake();
    };
    const onUp = (event: PointerEvent) => {
      // A press that moved was a turn of the map, not a choice.
      if (
        pressedAt &&
        Math.hypot(event.clientX - pressedAt[0], event.clientY - pressedAt[1]) <= 5
      ) {
        const under = pick([event.offsetX, event.offsetY]);
        const mark = under.district ? marks.get(under.district) : undefined;
        if (mark && mark.state === live.current.selected) {
          live.current.onSelectDistrict(mark.id);
        } else {
          live.current.onSelect(under.state);
        }
      }
      pressedAt = null;
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    // In the capture phase, so it runs before the controls' own wheel listener.
    canvas.addEventListener('wheel', onWheel, { passive: false, capture: true });
    controls.addEventListener('change', stage.wake);

    return () => {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel, { capture: true });
      stage.dispose();
      stageRef.current = null;
      flown.current = undefined;
    };
  }, [states]);

  useEffect(() => {
    if (districts) {
      stageRef.current?.setDistricts(districts);
    }
  }, [districts, states, failed]);

  // The box's size, and the parts of it the page's header and column cover.
  const reservedHeight = reserved?.height;
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) {
      return undefined;
    }
    stage.fit();
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => stage.fit());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [clearRight, compact, reservedHeight, states, failed]);

  // Values and the chosen state set where each place's color is going.
  useEffect(() => {
    stageRef.current?.retarget();
  }, [info, selected, districts, states, failed]);

  // The camera follows the chosen state, and goes back out without one.
  // A new stage opens on the place at once; after that, a change glides.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || flown.current === selected) {
      return;
    }
    const atOnce = flown.current === undefined;
    flown.current = selected;
    stage.flyToScope({ atOnce });
  }, [selected, compact, states, failed]);

  useEffect(() => {
    stageRef.current?.wake();
  }, [hot, plan, selectedDistrict]);

  if (failed) {
    return (
      <p
        role="note"
        style={{
          margin: 0,
          padding: spacing['2xl'],
          color: colors.text.secondary,
          fontSize: typography.fontSize.sm,
        }}
      >
        This browser cannot draw the map. The row of states below shows the same values.
      </p>
    );
  }

  const leaderText = {
    fontWeight: 600,
    fill: colors.gray[900],
    paintOrder: 'stroke',
    stroke: 'rgba(255, 255, 255, 0.92)',
    strokeLinejoin: 'round',
    fontVariantNumeric: 'tabular-nums',
  } as const;
  const pill = {
    display: 'flex',
    alignItems: 'center',
    margin: 0,
    padding: '6px 12px',
    borderRadius: 999,
    background: `${colors.white}D9`,
    border: `1px solid ${colors.border.light}`,
    color: colors.gray[700],
    fontSize: typography.fontSize.xs,
  } as const;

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
          cursor: 'grab',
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

      <div
        style={{
          position: 'absolute',
          left: compact ? spacing.lg : spacing.xl,
          bottom: compact ? spacing.sm : spacing.lg,
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: spacing.sm,
          pointerEvents: 'none',
        }}
      >
        {legend && (
          <div
            role="note"
            aria-label={`Color scale: light at ${legend.low} or less, dark at ${legend.high} or more`}
            style={{ ...pill, gap: spacing.sm, fontVariantNumeric: 'tabular-nums' }}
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
        <p
          role="note"
          aria-hidden={touched}
          style={{
            ...pill,
            gap: spacing.md,
            opacity: touched ? 0 : 1,
            transition: 'opacity 500ms ease-out',
          }}
        >
          {compact ? (
            <span style={hintPart}>
              <IconHandFinger size={14} aria-hidden /> Tap a state
            </span>
          ) : (
            <>
              <span style={hintPart}>
                <IconRotate3d size={14} aria-hidden /> Drag to turn and tilt
              </span>
              <span style={hintPart}>
                <IconMouse size={14} aria-hidden /> Scroll to zoom
              </span>
            </>
          )}
        </p>
      </div>

      {!compact && (
        <button
          type="button"
          aria-label="Reset the view"
          title="Reset the view"
          disabled={!moved}
          onClick={() => stageRef.current?.flyToScope({ home: true })}
          style={{
            position: 'absolute',
            right: clearRight + 20,
            bottom: spacing.lg,
            display: 'grid',
            placeItems: 'center',
            width: 34,
            height: 34,
            padding: 0,
            borderRadius: spacing.radius.container,
            background: `${colors.white}E6`,
            border: `1px solid ${colors.border.light}`,
            color: colors.gray[700],
            opacity: moved ? 1 : 0.4,
            cursor: moved ? 'pointer' : 'default',
          }}
        >
          <IconFocusCentered size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
