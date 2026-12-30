"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { colors } from "@/designTokens";
import { UK_CENTERS, US_CENTERS } from "./populationCenters";

const NODE_COUNT = 10000;
const NODE_SIZE = 1.5;
const HOVER_RADIUS = 110;
const HOVER_RADIUS_SQ = HOVER_RADIUS * HOVER_RADIUS;
const TWO_PI = Math.PI * 2;
const EASE_C1 = 2.2;
const EASE_C3 = EASE_C1 + 1;

function seededRandom(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 49297;
  return x - Math.floor(x);
}

interface Node {
  id: number;
  x: number;
  y: number;
  baseOpacity: number;
  baseSize: number;
  driftDuration: number;
  driftDelay: number;
  driftVariant: number;
}

// Box-Muller transform for gaussian jitter (seeded)
function gaussianJitter(seed: number, sigma: number): number {
  const u1 = Math.max(1e-10, seededRandom(seed));
  const u2 = seededRandom(seed + 1);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * sigma;
}

function createNode(
  nodeId: number,
  cx: number,
  cy: number,
  sigma: number,
): Node {
  const seed = nodeId * 7 + 42;
  return {
    id: nodeId,
    x: Math.max(0.01, Math.min(0.99, cx + gaussianJitter(seed, sigma))),
    y: Math.max(0.01, Math.min(0.99, cy + gaussianJitter(seed + 2, sigma))),
    baseOpacity: 0.08,
    baseSize: NODE_SIZE * (0.2 + seededRandom(seed + 9) * 1.8),
    driftDuration: 10 + seededRandom(seed + 6) * 14,
    driftDelay: seededRandom(seed + 7) * -20,
    driftVariant: Math.floor(seededRandom(seed + 8) * 4),
  };
}

export function generateGraph(countryId: string = "us"): Node[] {
  const centers = countryId === "uk" ? UK_CENTERS : US_CENTERS;
  const totalWeight = centers.reduce((sum, c) => sum + c[2], 0);
  const nodes: Node[] = [];

  // Distribute NODE_COUNT dots proportionally across population centers
  let nodeId = 0;
  for (const [cx, cy, weight] of centers) {
    const count = Math.round((weight / totalWeight) * NODE_COUNT);
    // Jitter radius scales with weight (bigger cities spread more)
    const sigma = 0.008 + (weight / totalWeight) * 0.04;
    for (let j = 0; j < count && nodeId < NODE_COUNT; j++) {
      nodes.push(createNode(nodeId, cx, cy, sigma));
      nodeId++;
    }
  }

  // Fill remaining dots (rounding leftovers) near random centers
  while (nodeId < NODE_COUNT) {
    const ci = Math.floor(seededRandom(nodeId * 7 + 42 + 99) * centers.length);
    const [cx, cy] = centers[ci];
    nodes.push(createNode(nodeId, cx, cy, 0.03));
    nodeId++;
  }

  return nodes;
}

// --- Canvas renderer ---

// Drift keyframe waypoints matching the original CSS animations
const DRIFT_KEYFRAMES: [number, number][][] = [
  [
    [0, 0],
    [3, -2],
    [-1, 3],
    [-3, -1],
  ],
  [
    [0, 0],
    [-2, 3],
    [3, 1],
    [1, -3],
  ],
  [
    [0, 0],
    [2, 2],
    [-3, -1],
    [1, -2],
  ],
  [
    [0, 0],
    [-1, -3],
    [2, -1],
    [-2, 2],
  ],
];

// Reusable buffer to avoid allocating a new array every frame per node
const _driftOut: [number, number] = [0, 0];

function getDrift(variant: number, t: number): [number, number] {
  const kf = DRIFT_KEYFRAMES[variant];
  const n = kf.length;
  const scaled = (((t % 1) + 1) % 1) * n; // ensure positive
  const i = Math.floor(scaled) % n;
  const frac = scaled - Math.floor(scaled);
  const next = (i + 1) % n;
  // Cosine ease between waypoints
  const ease = (1 - Math.cos(frac * Math.PI)) * 0.5;
  _driftOut[0] = kf[i][0] + (kf[next][0] - kf[i][0]) * ease;
  _driftOut[1] = kf[i][1] + (kf[next][1] - kf[i][1]) * ease;
  return _driftOut;
}

function parseHex(hex: string): [number, number, number] {
  if (hex.length === 4) {
    return [
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16),
      parseInt(hex[3] + hex[3], 16),
    ];
  }
  return [
    parseInt(hex.substring(1, 3), 16),
    parseInt(hex.substring(3, 5), 16),
    parseInt(hex.substring(5, 7), 16),
  ];
}

// Precomputed colour RGB tuples
const COLOR_GRAY: [number, number, number] = parseHex(colors.gray[300]);
const COLOR_PRIMARY: [number, number, number] = parseHex(colors.primary[500]);
const COLOR_PRIMARY_400: [number, number, number] = parseHex(
  colors.primary[400],
);

// Per-node mutable animation state (lives outside React)
interface AnimState {
  r: number;
  g: number;
  b: number;
  opacity: number;
  size: number;
}

interface HouseholdGraphProps {
  nodes: Node[];
}

export default function HouseholdGraph({ nodes }: HouseholdGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef<{ x: number; y: number } | null>(null);

  // Build per-node animation state once
  const animStates = useMemo(() => {
    return nodes.map(
      (): AnimState => ({
        r: COLOR_GRAY[0],
        g: COLOR_GRAY[1],
        b: COLOR_GRAY[2],
        opacity: 0, // start invisible for pop-in
        size: 0,
      }),
    );
  }, [nodes]);

  // Pop-in start times (radial from centre)
  const popStartTimes = useMemo(() => {
    const base = performance.now();
    return nodes.map((node) => {
      const dx = node.x - 0.5;
      const dy = node.y - 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      return base + (dist / 0.7) * 800;
    });
  }, [nodes]);

  // Main animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    let raf = 0;
    let lastFrame = performance.now();
    const startTime = performance.now();
    let cachedW = 0;
    let cachedH = 0;

    // Resize handler with DPR support; caches dimensions to avoid layout reads per frame
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      cachedW = rect.width;
      cachedH = rect.height;
      canvas.width = cachedW * dpr;
      canvas.height = cachedH * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const animate = (now: number) => {
      const w = cachedW;
      const h = cachedH;
      const dpr = window.devicePixelRatio || 1;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Frame-rate independent lerp factor
      const dt = Math.min((now - lastFrame) / 16.667, 4);
      lastFrame = now;
      const lerpFast = 1 - 0.82 ** dt; // ~0.18 per frame, mouse hover
      const lerpMedium = 1 - 0.92 ** dt; // ~0.08 per frame, back to rest

      const elapsed = (now - startTime) / 1000;
      const mouse = mouseRef.current;

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const state = animStates[i];

        // Pop-in: easeOutBack timing
        const popElapsed = now - popStartTimes[i];
        if (popElapsed <= 0) {
          continue;
        }
        const popT = Math.min(popElapsed / 500, 1);
        const popScale =
          popT >= 1
            ? 1
            : 1 + EASE_C3 * (popT - 1) ** 3 + EASE_C1 * (popT - 1) ** 2;

        // Drift
        const driftT = (elapsed - node.driftDelay) / node.driftDuration;
        const [driftX, driftY] = getDrift(node.driftVariant, driftT);

        const px = node.x * w + driftX;
        const py = node.y * h + driftY;

        // Determine target colour, opacity, and size
        let tr = COLOR_GRAY[0];
        let tg = COLOR_GRAY[1];
        let tb = COLOR_GRAY[2];
        let tOpacity = node.baseOpacity;
        let tSize = node.baseSize;
        let useFastLerp = false;

        // Mouse proximity
        if (mouse) {
          const dx = px - mouse.x;
          const dy = py - mouse.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < HOVER_RADIUS_SQ) {
            const dist = Math.sqrt(distSq);
            const prox = 1 - dist / HOVER_RADIUS;
            if (prox > 0.7) {
              [tr, tg, tb] = COLOR_PRIMARY;
            } else {
              [tr, tg, tb] = COLOR_PRIMARY_400;
            }
            tOpacity = node.baseOpacity + prox * 0.5;
            tSize = NODE_SIZE * (1 + prox * 0.8);
            useFastLerp = true;
          }
        }

        // Lerp current values toward targets
        const lf = useFastLerp ? lerpFast : lerpMedium;
        state.r += (tr - state.r) * lf;
        state.g += (tg - state.g) * lf;
        state.b += (tb - state.b) * lf;
        state.opacity += (tOpacity - state.opacity) * lf;
        state.size += (tSize - state.size) * lf;

        // Draw
        const size = state.size * popScale;
        if (size < 0.5) {
          continue;
        } // skip sub-pixel nodes
        const half = size * 0.5;
        const alpha = state.opacity * Math.min(popScale, 1);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = `rgb(${state.r | 0},${state.g | 0},${state.b | 0})`;
        ctx.beginPath();
        ctx.arc(px, py, half, 0, TWO_PI);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(animate);
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [nodes, animStates, popStartTimes]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    },
    [],
  );

  const handleMouseLeave = useCallback(() => {
    mouseRef.current = null;
  }, []);

  return (
    <canvas
      ref={canvasRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "all",
      }}
    />
  );
}
