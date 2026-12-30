import { act } from '@test-utils';
import { onTestFinished, vi } from 'vitest';
import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';
import {
  layoutSwarm,
  type SwarmInput,
} from '@/components/flagship/report/survey-households/swarmLayout';

/** The chart's size in a test's page: a phone 375 px wide, whose section is 341 px inside its border. */
export const PHONE_CHART = { width: 341, height: 400 };
export const WIDE_CHART = { width: 1200, height: 640 };

/** The circles drawn inside the chart: each with a place, a radius above zero, and none of it outside. */
export function circlesInside(
  { x, y, radius }: HouseholdCircles,
  width: number,
  height: number
): number {
  let count = 0;
  for (let index = 0; index < radius.length; index += 1) {
    const inside =
      radius[index] > 0 &&
      x[index] - radius[index] >= -0.01 &&
      x[index] + radius[index] <= width + 0.01 &&
      y[index] - radius[index] >= -0.01 &&
      y[index] + radius[index] <= height + 0.01;
    if (inside) {
      count += 1;
    }
  }
  return count;
}

/**
 * The deepest that any two circles reach into each other, in pixels: 0 where
 * none overlap. Only circles in neighbouring cells of a grid can touch, since
 * a cell is as wide as the largest circle. A household with no circle has a
 * radius of 0, and touches none.
 */
export function deepestOverlap(
  { x, y, radius }: HouseholdCircles,
  width: number,
  height: number
): number {
  const cellSize = 2 * radius.reduce((largest, value) => Math.max(largest, value), 0);
  const columns = Math.ceil(width / cellSize) + 2;
  const rows = Math.ceil(height / cellSize) + 2;
  const cells: number[][] = Array.from({ length: columns * rows }, () => []);
  let deepest = 0;
  for (let circle = 0; circle < radius.length; circle += 1) {
    if (radius[circle] === 0) {
      continue;
    }
    const cell =
      (Math.floor(y[circle] / cellSize) + 1) * columns + Math.floor(x[circle] / cellSize) + 1;
    for (const rowAbove of [-columns, 0, columns]) {
      for (let near = cell + rowAbove - 1; near <= cell + rowAbove + 1; near += 1) {
        for (const other of cells[near] ?? []) {
          const distance = Math.hypot(x[circle] - x[other], y[circle] - y[other]);
          deepest = Math.max(deepest, radius[circle] + radius[other] - distance);
        }
      }
    }
    cells[cell].push(circle);
  }
  return deepest;
}

/**
 * A canvas context that keeps the circles of each filled path. jsdom draws
 * nothing, so this is what a test sees of a chart.
 */
export function recordingCanvasContext() {
  let circlesInPath = 0;
  let filledPaths: [colour: string, circles: number][] = [];
  const context = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    beginPath: vi.fn(() => {
      circlesInPath = 0;
    }),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(() => {
      circlesInPath += 1;
    }),
    fill: vi.fn(() => {
      filledPaths.push([context.fillStyle, circlesInPath]);
    }),
    // A cleared canvas shows none of the earlier paths.
    clearRect: vi.fn(() => {
      filledPaths = [];
    }),
    setTransform: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
  };
  return {
    context: context as unknown as CanvasRenderingContext2D,
    circlesByColour: () => filledPaths,
    circleCount: () => filledPaths.reduce((total, [, circles]) => total + circles, 0),
  };
}

/** Gives every canvas in the page one recording context, until the test ends. */
export function recordCanvases() {
  const recording = recordingCanvasContext();
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = (() => recording.context) as never;
  onTestFinished(() => {
    HTMLCanvasElement.prototype.getContext = getContext;
  });
  return recording;
}

/**
 * Gives each canvas in the page a recording context of its own, until the
 * test ends: for a page with more than one chart.
 */
export function recordCanvasesApart() {
  const recordings = new Map<HTMLCanvasElement, ReturnType<typeof recordingCanvasContext>>();
  const recordingOf = (canvas: HTMLElement) => {
    const recording = recordings.get(canvas as HTMLCanvasElement) ?? recordingCanvasContext();
    recordings.set(canvas as HTMLCanvasElement, recording);
    return recording;
  };
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return recordingOf(this).context;
  } as never;
  onTestFinished(() => {
    HTMLCanvasElement.prototype.getContext = getContext;
  });
  return { recordingOf };
}

/**
 * Stands in for the browser's layout, which jsdom has none of: every
 * observed element is told `size`, now and when `resize` changes it. The
 * caller ends it with `vi.unstubAllGlobals`.
 */
export function stubChartSize(size: { width: number; height: number }) {
  let current = size;
  const observers = new Set<{ report: () => void }>();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly targets = new Set<Element>();
      constructor(private readonly callback: ResizeObserverCallback) {
        observers.add(this);
      }
      report() {
        for (const target of this.targets) {
          const entry = { target, contentRect: { ...current } } as unknown as ResizeObserverEntry;
          this.callback([entry], this as unknown as ResizeObserver);
        }
      }
      observe(target: Element) {
        this.targets.add(target);
        this.report();
      }
      unobserve(target: Element) {
        this.targets.delete(target);
      }
      disconnect() {
        this.targets.clear();
        observers.delete(this);
      }
    }
  );
  return {
    resize: (next: { width: number; height: number }) =>
      act(() => {
        current = next;
        observers.forEach((observer) => observer.report());
      }),
  };
}

/** A Web Worker a test answers for: it lays circles out only once told to. */
export class FakeLayoutWorker {
  /** Every worker started, in order. A test empties it first. */
  static started: FakeLayoutWorker[] = [];

  input: SwarmInput | null = null;
  ended = false;
  onmessage: ((event: { data: HouseholdCircles }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    FakeLayoutWorker.started.push(this);
  }

  postMessage(input: SwarmInput) {
    this.input = input;
  }

  terminate() {
    this.ended = true;
  }

  /** Answers with the circles, as the worker's own script does. */
  answer() {
    this.onmessage?.({ data: layoutSwarm(this.input!) });
  }

  /** Fails as a worker whose script cannot load does. */
  fail() {
    this.onerror?.();
  }
}
