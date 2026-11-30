import { useEffect, useRef, useState } from 'react';
import { IconHandFinger, IconMouse, IconRotate3d } from '@tabler/icons-react';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { colors, spacing, typography } from '@/designTokens';
import type { MapShape } from '@/hooks/useExploreData';
import { reliefColor } from '@/libs/flagship/explore/reliefScale';

export interface ReliefLabel {
  /** A state's two-letter code. */
  code: string;
  name: string;
  /** The formatted value. */
  value: string;
}

interface ReliefModelProps {
  shapes: MapShape[];
  /** Each state's place on the scale, 0 to 1; a state without a value is left out. */
  positions: Record<string, number>;
  /** True where the measure has no state values: every block lies flat. */
  flat: boolean;
  /** The chosen state's code, or null for the whole country. */
  selected: string | null;
  /** The state under the pointer, here or in the skyline. */
  hot: string | null;
  /** Every state with a value, highest first: each gets a label on a leader line. */
  labels: ReliefLabel[];
  /** Pixels on the right that the page's column covers; the country keeps clear of them. */
  clearRight: number;
  /** The box at the top left that the page's header covers: labels keep out of it. */
  reserved?: { width: number; height: number };
  /** A phone: the model does not turn or zoom, so the page can scroll, and few labels show. */
  compact: boolean;
  onHover: (code: string | null) => void;
  onSelect: (code: string | null) => void;
}

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 620;
const HEIGHT_MIN = 5;
const HEIGHT_MAX = 78;
const HEIGHT_FLAT = 2.5;
/** How far the other states sink and fade once one is chosen. */
const OTHERS_HEIGHT = 0.45;
const OTHERS_FADE = 0.45;
const GLIDE_MS = 1100;
const HOME_TARGET = new THREE.Vector3(-30, 70, 0);
/** The opening view: tilted, and turned a little, so the heights read without a drag. */
const HOME_TILT = 0.93;
const HOME_TURN = -0.3;
const HOME_DISTANCE = 1400;
/** Half of the width the opening view must hold, in the model's units. */
const HOME_HALF_WIDTH = 590;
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
/** How far the block under the pointer rises, and how long that takes. */
const HOVER_LIFT = 7;
const HOVER_MS = 180;
/** A label stands this many pixels above its block, on a thin line. */
const LEADER = 18;
/** Small eastern states: their labels stand out at sea, in a column. */
const CALLOUT_STATES = ['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC'];
const CALLOUT_X = MAP_WIDTH / 2 + 8;
const CALLOUT_GAP = 27;
const REST_COLOR = new THREE.Color(colors.gray[200]);
const GROUND = colors.gray[100];

interface Slab {
  code: string;
  /** The block's vertices in the one mesh that holds every state. */
  start: number;
  count: number;
  height: number;
  toHeight: number;
  color: THREE.Color;
  toColor: THREE.Color;
  /** 0 to 1: how far the block has risen and lightened under the pointer. */
  lift: number;
  /** Where the label of a small eastern state stands, out at sea. */
  callout?: THREE.Vector3;
  /** The middle of the state on the ground, and its larger side. */
  center: THREE.Vector3;
  size: number;
  /** The state's outlines on the ground, for the pointer: no triangle is tested. */
  footprint: Footprint[];
}

/** One polygon of a state: its outer ring, its holes, and the box around it. */
interface Footprint {
  outer: THREE.Vector2[];
  holes: THREE.Vector2[][];
  box: [number, number, number, number];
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

/** Where along a block's height the pointer's ray is tried: its top, its middle, the ground. */
const PICK_LEVELS = [1, 0.5, 0];

/**
 * The block a ray meets first. The ray is tried against each state's
 * outline at a few heights, which costs a few hundred comparisons; a
 * ray cast against the blocks' triangles cost most of every frame.
 */
function pickSlab(slabs: Iterable<Slab>, ray: THREE.Ray): string | null {
  const { origin, direction } = ray;
  if (direction.z >= 0) {
    return null;
  }
  let best: string | null = null;
  let nearest = Infinity;
  for (const slab of slabs) {
    for (const level of PICK_LEVELS) {
      const t = (slab.height * level - origin.z) / direction.z;
      if (t >= nearest) {
        break;
      }
      if (
        t > 0 &&
        inFootprint(slab.footprint, origin.x + direction.x * t, origin.y + direction.y * t)
      ) {
        nearest = t;
        best = slab.code;
        break;
      }
    }
  }
  return best;
}

interface Stage {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  slabs: Map<string, Slab>;
  /** Frames left to draw; the loop stops at zero. */
  awake: number;
  wake: () => void;
  /** Moves the camera to look at a point from an offset: a glide, or at once. */
  flyTo: (target: THREE.Vector3, offset: THREE.Vector3, atOnce?: boolean) => void;
  fit: (clearRight: number, compact: boolean) => void;
  /** The direction the camera looks from now; a flight to a state keeps it. */
  direction: () => THREE.Vector3;
  dispose: () => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

const hintPart = { display: 'inline-flex', alignItems: 'center', gap: 4 } as const;

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

const LIT = 0.22;

/** Every state's block in one mesh, so a frame is one draw call, not one per state. */
interface Relief {
  slabs: Map<string, Slab>;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** Writes a block's height and color into the mesh. */
  paint: (slab: Slab) => void;
  /** Sends the written blocks to the GPU. */
  commit: () => void;
}

/** One block per state, cut from its outline on an Albers projection. */
function buildRelief(shapes: MapShape[], scene: THREE.Scene): Relief {
  const projection = geoAlbersUsa().fitSize([MAP_WIDTH, MAP_HEIGHT], {
    type: 'FeatureCollection',
    features: shapes,
  });
  const path = geoPath(projection);
  const slabs = new Map<string, Slab>();
  const blocks: THREE.BufferGeometry[] = [];
  let total = 0;
  for (const shape of shapes) {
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
    if (!outlines.length) {
      continue;
    }
    // Each block is cut one unit tall; its real height is written into the mesh.
    const block = new THREE.ExtrudeGeometry(outlines, {
      depth: 1,
      bevelEnabled: false,
    }).toNonIndexed();
    const count = block.getAttribute('position').count;
    blocks.push(block);
    const [[x0, y0], [x1, y1]] = path.bounds(shape);
    const [cx, cy] = path.centroid(shape);
    slabs.set(shape.properties.id, {
      code: shape.properties.id,
      start: total,
      count,
      height: HEIGHT_FLAT,
      toHeight: HEIGHT_FLAT,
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
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  /** 1 for a vertex on a block's top, 0 for one on the ground. */
  const tops = new Uint8Array(total);
  let offset = 0;
  for (const block of blocks) {
    const position = block.getAttribute('position').array;
    positions.set(position, offset * 3);
    normals.set(block.getAttribute('normal').array, offset * 3);
    for (let i = 0; i < position.length / 3; i++) {
      tops[offset + i] = position[i * 3 + 2] > 0.5 ? 1 : 0;
    }
    offset += position.length / 3;
    block.dispose();
  }
  const merged = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage);
  merged.setAttribute('position', position);
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', color);
  const mesh = new THREE.Mesh(
    merged,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // The blocks change height, so the mesh's first bounds would go stale.
  mesh.frustumCulled = false;
  scene.add(mesh);

  // The callouts stand in a column east of the coast, north to south.
  let calloutY = Infinity;
  for (const slab of CALLOUT_STATES.map((code) => slabs.get(code))
    .filter((slab): slab is Slab => !!slab)
    .sort((a, b) => b.center.y - a.center.y)) {
    calloutY = Math.min(slab.center.y + 30, calloutY - CALLOUT_GAP);
    slab.callout = new THREE.Vector3(CALLOUT_X, calloutY, 0);
  }

  const shade = new THREE.Color();
  const paint = (slab: Slab) => {
    const lift = easeOut(slab.lift);
    // Brighter, not whiter: white mixed into a dark teal would turn it grey.
    shade.copy(slab.color).multiplyScalar(1 + LIT * lift);
    const top = slab.height + HOVER_LIFT * lift;
    for (let i = slab.start; i < slab.start + slab.count; i++) {
      positions[i * 3 + 2] = tops[i] * top;
      colors[i * 3] = shade.r;
      colors[i * 3 + 1] = shade.g;
      colors[i * 3 + 2] = shade.b;
    }
  };
  for (const slab of slabs.values()) {
    paint(slab);
  }
  return {
    slabs,
    mesh,
    paint,
    commit: () => {
      position.needsUpdate = true;
      color.needsUpdate = true;
    },
  };
}

interface LabelPlan {
  /** The order in which labels claim room: the first keeps its place. */
  order: string[];
  /** Each label's width in pixels, from its text. */
  width: Map<string, number>;
  /** The labels a phone shows without a hover: the two highest and the two lowest. */
  keep: Set<string>;
}

/** Which label comes first, and how wide each is. */
function planLabels(labels: ReliefLabel[], selected: string | null, hot: string | null): LabelPlan {
  const ends: string[] = [];
  for (let i = 0, j = labels.length - 1; i <= j; i++, j--) {
    ends.push(labels[i].code);
    if (j > i) {
      ends.push(labels[j].code);
    }
  }
  const first = [selected, hot].filter((code): code is string => !!code);
  return {
    order: [...new Set([...first, ...ends])],
    width: new Map(
      labels.map((label) => [
        label.code,
        first.includes(label.code)
          ? (label.name.length + label.value.length + 1) * 7.4
          : (label.value.length + (CALLOUT_STATES.includes(label.code) ? 3 : 0)) * 6.8,
      ])
    ),
    keep: new Set([...labels.slice(0, 2), ...labels.slice(-2)].map((label) => label.code)),
  };
}

/**
 * The Explore page's relief model: the country as blocks on a table,
 * each state as tall and as dark as its value. The camera glides to a
 * chosen state; the others sink and fade. The page's skyline lists the
 * same values for keyboards and screen readers, and stands in where the
 * browser has no WebGL.
 */
export default function ReliefModel({
  shapes,
  positions,
  flat,
  selected,
  hot,
  labels,
  clearRight,
  reserved,
  compact,
  onHover,
  onSelect,
}: ReliefModelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const labelRefs = useRef(new Map<string, SVGGElement>());
  /** What the frame loop needs to place the labels; no frame reads React state. */
  const labelPlan = useRef<LabelPlan>({ order: [], width: new Map(), keep: new Set() });
  const view = useRef({ selected, compact, reserved });
  const hotRef = useRef(hot);
  /** The place the camera last went to; undefined before a stage's first move. */
  const flown = useRef<string | null | undefined>(undefined);
  const handlers = useRef({ onHover, onSelect });
  const [failed, setFailed] = useState(false);
  /** True after the first turn, zoom or tap: the hint has done its work. */
  const [touched, setTouched] = useState(false);
  const touch = useRef(() => setTouched(true));
  view.current = { selected, compact, reserved };
  labelPlan.current = planLabels(labels, selected, hot);
  hotRef.current = hot;
  handlers.current = { onHover, onSelect };

  // The stage: built once for the shapes, driven through refs after that,
  // so a hover or a new measure never rebuilds the scene.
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
    // Above 1.5 the picture is no sharper to the eye, and each frame costs more.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // The sun does not move: the shadows are drawn again only while a block changes height.
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(GROUND, 2600, 5600);
    const camera = new THREE.PerspectiveCamera(27, 1, 10, 6000);
    camera.up.set(0, 0, 1);
    scene.add(new THREE.HemisphereLight(colors.white, colors.gray[200], 2.1));
    const sun = new THREE.DirectionalLight(colors.white, 1.5);
    sun.position.set(-520, -380, 760);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -720,
      right: 720,
      top: 520,
      bottom: -520,
      near: 100,
      far: 2200,
    });
    sun.shadow.radius = 9;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 1.2;
    scene.add(sun);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(6000, 6000),
      new THREE.ShadowMaterial({ color: colors.primary[900], opacity: 0.2 })
    );
    ground.receiveShadow = true;
    scene.add(ground);

    const relief = buildRelief(shapes, scene);
    const { slabs } = relief;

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
    let frame = 0;
    let drawing = false;
    let lastFrame = 0;
    /** The state the pointer is over, as last told to the page. */
    let hovered: string | null = null;
    /** The pointer over the canvas, in the canvas's own pixels; null when it is elsewhere. */
    let pointer: [number, number] | null = null;
    let pressedAt: [number, number] | null = null;
    /** The canvas's size on the page, kept from the last fit, so no frame measures the layout. */
    const size = { width: 1, height: 1, usable: 1 };
    const raycaster = new THREE.Raycaster();
    const point = new THREE.Vector2();
    const projected = new THREE.Vector3();

    const pick = ([x, y]: [number, number]): string | null => {
      point.set((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1);
      raycaster.setFromCamera(point, camera);
      return pickSlab(slabs.values(), raycaster.ray);
    };

    const rects: [number, number, number, number][] = [];
    const hide = (element: SVGGElement) => {
      if (element.style.opacity !== '0') {
        element.style.opacity = '0';
      }
    };
    /**
     * Puts each label over its block, in this frame, with no React render.
     * The chosen and hovered states come first, then the highest and lowest;
     * a label that would cover one already placed, or whose block is behind
     * another, fades out.
     */
    const placeLabels = () => {
      const { order, width, keep } = labelPlan.current;
      const { selected: chosen, compact: phone, reserved: header } = view.current;
      rects.length = 0;
      if (header) {
        rects.push([0, 0, header.width, header.height]);
      }
      for (const code of order) {
        const element = labelRefs.current.get(code);
        const slab = slabs.get(code);
        if (!element || !slab) {
          continue;
        }
        const strong = code === chosen || code === hotRef.current;
        if (phone && !strong && !keep.has(code)) {
          hide(element);
          continue;
        }
        projected
          .copy(slab.center)
          .setZ(slab.height + HOVER_LIFT * easeOut(slab.lift))
          .project(camera);
        if (projected.z > 1) {
          hide(element);
          continue;
        }
        const x = ((projected.x + 1) / 2) * size.width;
        const y = ((1 - projected.y) / 2) * size.height;
        let dx = 0;
        let dy = -LEADER;
        if (slab.callout) {
          projected.copy(slab.callout).project(camera);
          dx = ((projected.x + 1) / 2) * size.width - x;
          dy = ((1 - projected.y) / 2) * size.height - y;
        }
        const wide = (width.get(code) ?? 30) + 6;
        // A label at sea starts at its point; the others stand centered on theirs.
        const left = x + dx - (slab.callout ? 0 : wide / 2);
        const box: [number, number, number, number] = [left, y + dy - 17, left + wide, y + dy + 2];
        const outside = box[2] < 0 || box[2] > size.usable || box[3] < 0 || box[1] > size.height;
        const covered =
          !strong &&
          (rects.some((r) => box[0] < r[2] && box[2] > r[0] && box[1] < r[3] && box[3] > r[1]) ||
            isBehind(slab, x, y));
        if (outside || covered) {
          hide(element);
          continue;
        }
        rects.push(box);
        element.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        if (slab.callout) {
          const line = element.firstElementChild as SVGLineElement;
          const text = element.lastElementChild as SVGTextElement;
          line.setAttribute('x2', dx.toFixed(1));
          line.setAttribute('y2', dy.toFixed(1));
          text.setAttribute('x', (dx + 4).toFixed(1));
          text.setAttribute('y', (dy + 4).toFixed(1));
        }
        if (element.style.opacity !== '1') {
          element.style.opacity = '1';
        }
      }
    };
    /** True where another block stands between the camera and the top of this one. */
    const isBehind = (slab: Slab, x: number, y: number): boolean => {
      const front = pick([x, y]);
      return !!front && front !== slab.code;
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
      const distance = camera.position.distanceTo(controls.target);
      const from = Math.log(distance);
      const share = still ? 1 : 1 - Math.exp(-elapsed / ZOOM_MS);
      let to = from + (zoomGoal - from) * share;
      if (Math.abs(zoomGoal - to) < 0.002) {
        to = zoomGoal;
        zoomGoal = null;
      }
      const next = Math.exp(to);
      const scale = next / distance;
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
          distance < HOME_DISTANCE
            ? Math.max(0, (HOME_DISTANCE - next) / (HOME_DISTANCE - distance))
            : 0.8;
        shift
          .copy(controls.target)
          .sub(HOME_TARGET)
          .multiplyScalar(keep - 1);
        controls.target.add(shift);
        camera.position.add(shift);
      }
      stage.awake = Math.max(stage.awake, 2);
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
      let rising = false;
      let painted = false;
      for (const slab of slabs.values()) {
        const gap = slab.toHeight - slab.height;
        const lift = slab.code === hotRef.current ? 1 : 0;
        let changed = false;
        if (slab.lift !== lift) {
          const step = still ? 1 : elapsed / HOVER_MS;
          slab.lift = lift ? Math.min(1, slab.lift + step) : Math.max(0, slab.lift - step);
          rising = true;
          changed = true;
        }
        if (gap !== 0) {
          slab.height = still || Math.abs(gap) < 0.02 ? slab.toHeight : slab.height + gap * 0.11;
          rising = true;
          changed = true;
        }
        if (!slab.color.equals(slab.toColor)) {
          const far =
            Math.abs(slab.color.r - slab.toColor.r) +
            Math.abs(slab.color.g - slab.toColor.g) +
            Math.abs(slab.color.b - slab.toColor.b);
          if (still || far < 0.004) {
            slab.color.copy(slab.toColor);
          } else {
            slab.color.lerp(slab.toColor, 0.12);
          }
          changed = true;
          stage.awake = Math.max(stage.awake, 2);
        }
        if (changed) {
          relief.paint(slab);
          painted = true;
        }
      }
      if (painted) {
        relief.commit();
      }
      if (rising) {
        renderer.shadowMap.needsUpdate = true;
        stage.awake = Math.max(stage.awake, 2);
      }
      // A press is a turn of the model, and a glide moves the country under a still pointer.
      if (pointer && !pressedAt && !glide) {
        const code = pick(pointer);
        if (code !== hovered) {
          hovered = code;
          handlers.current.onHover(code);
          canvas.style.cursor = code ? 'pointer' : 'grab';
        }
      }
      renderer.render(scene, camera);
      placeLabels();
      drawing = false;
      stage.awake -= 1;
      if (stage.awake > 0) {
        frame = requestAnimationFrame(draw);
      }
    };

    const stage: Stage = {
      renderer,
      camera,
      controls,
      slabs,
      awake: 0,
      // A few frames: the loop keeps itself awake while anything still moves.
      wake: () => {
        stage.awake = Math.max(stage.awake, 3);
        if (!frame && !drawing) {
          frame = requestAnimationFrame(draw);
        }
      },
      flyTo: (target, offset, atOnce) => {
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
      },
      direction: () => camera.position.clone().sub(controls.target).normalize(),
      fit: (right, phone) => {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) {
          return;
        }
        size.width = width;
        size.height = height;
        renderer.setSize(width, height, false);
        renderer.shadowMap.needsUpdate = true;
        camera.aspect = width / height;
        // Shift the country left of the page's column, and widen the view on a narrow box.
        // On a phone the country also moves up, into the middle of its box.
        camera.setViewOffset(width, height, right / 2, phone ? height * 0.13 : 0, width, height);
        // The view is as wide as the country needs, whatever the shape of the box.
        const aspect = Math.max(0.5, (width - right) / height);
        camera.fov = THREE.MathUtils.clamp(
          THREE.MathUtils.radToDeg(2 * Math.atan(HOME_HALF_WIDTH / HOME_DISTANCE / aspect)),
          24,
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
      dispose: () => {
        cancelAnimationFrame(frame);
        controls.dispose();
        relief.mesh.geometry.dispose();
        relief.mesh.material.dispose();
        ground.geometry.dispose();
        ground.material.dispose();
        renderer.dispose();
      },
    };
    stageRef.current = stage;

    const onMove = (event: PointerEvent) => {
      pointer = [event.offsetX, event.offsetY];
      stage.wake();
    };
    const onLeave = () => {
      pointer = null;
      if (hovered) {
        hovered = null;
        handlers.current.onHover(null);
      }
    };
    const onDown = (event: PointerEvent) => {
      pressedAt = [event.clientX, event.clientY];
      glide = null;
      zoomGoal = null;
      touch.current();
    };
    const onWheel = (event: WheelEvent) => {
      touch.current();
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
      const now = Math.log(camera.position.distanceTo(controls.target));
      zoomGoal = THREE.MathUtils.clamp(
        (zoomGoal ?? now) + pixels * ZOOM_PER_PIXEL,
        Math.log(MIN_DISTANCE),
        Math.log(MAX_DISTANCE)
      );
      stage.wake();
    };
    const onUp = (event: PointerEvent) => {
      // A press that moved was a turn of the model, not a choice.
      if (
        pressedAt &&
        Math.hypot(event.clientX - pressedAt[0], event.clientY - pressedAt[1]) <= 5
      ) {
        handlers.current.onSelect(pick([event.offsetX, event.offsetY]));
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
  }, [shapes]);

  // The box's size, and the part of it the page's column covers.
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) {
      return undefined;
    }
    stage.fit(clearRight, compact);
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => stage.fit(clearRight, compact));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [clearRight, compact, shapes, failed]);

  // Values and the chosen state set where each block is going.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }
    for (const slab of stage.slabs.values()) {
      const position = positions[slab.code];
      const other = !!selected && slab.code !== selected;
      if (flat || position === undefined) {
        slab.toHeight = HEIGHT_FLAT;
        slab.toColor = REST_COLOR.clone();
      } else {
        const color = new THREE.Color(reliefColor(position));
        slab.toHeight =
          (HEIGHT_MIN + position * (HEIGHT_MAX - HEIGHT_MIN)) * (other ? OTHERS_HEIGHT : 1);
        slab.toColor = other ? color.lerp(REST_COLOR, OTHERS_FADE) : color;
      }
    }
    stage.wake();
  }, [positions, flat, selected, shapes, failed]);

  // The camera follows the chosen state, and goes back out without one.
  // A new stage opens on the place at once; after that, a change glides.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || flown.current === selected) {
      return;
    }
    const atOnce = flown.current === undefined;
    flown.current = selected;
    const slab = selected ? stage.slabs.get(selected) : null;
    if (slab) {
      // A phone's view is wider, so the camera goes nearer there.
      const distance = THREE.MathUtils.clamp(slab.size * 6.5, 900, 1200) * (compact ? 0.62 : 1);
      stage.flyTo(slab.center, stage.direction().multiplyScalar(distance), atOnce);
    } else {
      stage.flyTo(HOME_TARGET, HOME_OFFSET, atOnce);
    }
  }, [selected, compact, shapes, failed]);

  useEffect(() => {
    stageRef.current?.wake();
  }, [hot, labels, compact]);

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
        This browser cannot draw the 3D model. The row of states below shows the same values.
      </p>
    );
  }

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="A 3D model of the United States. Each state stands as tall as its value. The list of states after it gives the same values."
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          cursor: 'grab',
          touchAction: compact ? 'pan-y' : 'none',
        }}
        data-testid="relief-model"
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
        {labels.map((label) => {
          const strong = label.code === hot || label.code === selected;
          const atSea = CALLOUT_STATES.includes(label.code);
          return (
            <g
              key={label.code}
              ref={(element) => {
                if (element) {
                  labelRefs.current.set(label.code, element);
                } else {
                  labelRefs.current.delete(label.code);
                }
              }}
              style={{ opacity: 0, transition: 'opacity 160ms ease-out' }}
            >
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={-LEADER + 3}
                stroke={colors.gray[900]}
                strokeOpacity={strong ? 0.9 : 0.45}
                strokeWidth={1}
              />
              <text
                x={0}
                y={-LEADER}
                textAnchor={atSea ? 'start' : 'middle'}
                style={{
                  fontSize: strong ? 12.5 : 11,
                  fontWeight: strong ? 700 : 600,
                  fill: colors.gray[900],
                  paintOrder: 'stroke',
                  stroke: 'rgba(255, 255, 255, 0.9)',
                  strokeWidth: strong ? 4 : 3,
                  strokeLinejoin: 'round',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {strong
                  ? `${label.name} ${label.value}`
                  : atSea
                    ? `${label.code} ${label.value}`
                    : label.value}
              </text>
            </g>
          );
        })}
      </svg>
      <p
        role="note"
        aria-hidden={touched}
        style={{
          position: 'absolute',
          left: compact ? spacing.lg : spacing.xl,
          bottom: compact ? spacing.sm : spacing.lg,
          display: 'flex',
          alignItems: 'center',
          gap: spacing.md,
          margin: 0,
          padding: '6px 12px',
          borderRadius: 999,
          background: `${colors.white}CC`,
          border: `1px solid ${colors.border.light}`,
          color: colors.text.secondary,
          fontSize: typography.fontSize.xs,
          pointerEvents: 'none',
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
  );
}
