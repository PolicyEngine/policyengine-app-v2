import { useEffect, useRef, useState } from 'react';
import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';

/** A chart's circles, with what they were laid out from. */
export interface CircleLayout<Input, Circles extends HouseholdCircles = HouseholdCircles> {
  input: Input;
  circles: Circles;
}

/** How a kind of chart lays its circles out. The same object at each render. */
export interface CircleLayoutMethod<Input, Circles extends HouseholdCircles = HouseholdCircles> {
  layOut: (input: Input) => Circles;
  /** Starts the Web Worker that answers an input with what `layOut` gives for it. */
  startWorker: () => Worker;
  /** Whether a chart's next input differs from its last only in the chart's size. */
  onlyResized?: (last: Input, next: Input) => boolean;
}

/** How long a chart's size must stay the same before its circles are laid out for it, in ms. */
const RESIZE_SETTLE_MS = 150;

/**
 * The circles for `input`, laid out in a Web Worker so that the page keeps
 * answering while it runs. Until a new layout is ready the last one stays.
 * A newer input ends the layout before it, and a chart that changes size,
 * as a window's edge is dragged, is laid out once the size settles. Where
 * the browser has no workers, or cannot start this one, the page lays the
 * circles out itself.
 */
export function useCircleLayout<Input, Circles extends HouseholdCircles = HouseholdCircles>(
  input: Input | null,
  { layOut, startWorker, onlyResized }: CircleLayoutMethod<Input, Circles>
): CircleLayout<Input, Circles> | null {
  const [layout, setLayout] = useState<CircleLayout<Input, Circles> | null>(null);
  const shownInput = useRef<Input | null>(null);

  useEffect(() => {
    if (!input) {
      return;
    }
    const show = (circles: Circles) => {
      shownInput.current = input;
      setLayout({ input, circles });
    };
    const layOutHere = () => show(layOut(input));
    let worker: Worker | undefined;
    const start = () => {
      try {
        worker = startWorker();
      } catch {
        layOutHere();
        return;
      }
      worker.onmessage = ({ data }: MessageEvent<Circles>) => {
        show(data);
        worker?.terminate();
      };
      worker.onerror = () => {
        worker?.terminate();
        layOutHere();
      };
      worker.postMessage(input);
    };
    const waitsForSize = !!shownInput.current && !!onlyResized?.(shownInput.current, input);
    const timer = waitsForSize ? setTimeout(start, RESIZE_SETTLE_MS) : undefined;
    if (!waitsForSize) {
      start();
    }
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [input, layOut, startWorker, onlyResized]);

  return layout;
}
