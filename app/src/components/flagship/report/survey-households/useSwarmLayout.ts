import { useEffect, useRef, useState } from 'react';
import type { HouseholdCircles } from '@/components/flagship/report/survey-households/householdCircles';
import {
  layoutSwarm,
  type SwarmInput,
} from '@/components/flagship/report/survey-households/swarmLayout';

/** A chart's circles, with what they were laid out from. */
export interface SwarmLayout {
  input: SwarmInput;
  circles: HouseholdCircles;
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
export function useSwarmLayout(input: SwarmInput | null): SwarmLayout | null {
  const [layout, setLayout] = useState<SwarmLayout | null>(null);
  const shownInput = useRef<SwarmInput | null>(null);

  useEffect(() => {
    if (!input) {
      return;
    }
    const show = (circles: HouseholdCircles) => {
      shownInput.current = input;
      setLayout({ input, circles });
    };
    const layOutHere = () => show(layoutSwarm(input));
    let worker: Worker | undefined;
    const start = () => {
      try {
        worker = new Worker(new URL('./swarmLayout.worker.ts', import.meta.url), {
          type: 'module',
        });
      } catch {
        layOutHere();
        return;
      }
      worker.onmessage = ({ data }: MessageEvent<HouseholdCircles>) => {
        show(data);
        worker?.terminate();
      };
      worker.onerror = () => {
        worker?.terminate();
        layOutHere();
      };
      worker.postMessage(input);
    };
    const onlyResized =
      shownInput.current?.incomes === input.incomes && shownInput.current.sizes === input.sizes;
    const timer = onlyResized ? setTimeout(start, RESIZE_SETTLE_MS) : undefined;
    if (!onlyResized) {
      start();
    }
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [input]);

  return layout;
}
