import { act } from '@test-utils';
import { vi } from 'vitest';

/** The chart's size in a test's page: a phone 375 px wide, whose section is 341 px inside its border. */
export const PHONE_CHART = { width: 341, height: 400 };
export const WIDE_CHART = { width: 1200, height: 640 };

/**
 * A canvas context that keeps the circles of each filled path. jsdom draws
 * nothing, so this is what a test sees of a chart.
 */
export function recordingCanvasContext() {
  let circlesInPath = 0;
  let filledPaths: [colour: string, circles: number][] = [];
  const context = {
    fillStyle: '',
    beginPath: vi.fn(() => {
      circlesInPath = 0;
    }),
    moveTo: vi.fn(),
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
  };
  return {
    context: context as unknown as CanvasRenderingContext2D,
    circlesByColour: () => filledPaths,
    circleCount: () => filledPaths.reduce((total, [, circles]) => total + circles, 0),
  };
}

/** Gives every canvas in the page one recording context, until `vi.restoreAllMocks`. */
export function recordCanvases() {
  const recording = recordingCanvasContext();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recording.context as never);
  return recording;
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
