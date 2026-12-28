import {
  layoutSwarm,
  type SwarmInput,
} from '@/components/flagship/report/survey-households/swarmLayout';
import {
  useCircleLayout,
  type CircleLayoutMethod,
} from '@/components/flagship/report/survey-households/useCircleLayout';

const SWARM_LAYOUT: CircleLayoutMethod<SwarmInput> = {
  layOut: layoutSwarm,
  startWorker: () =>
    new Worker(new URL('./swarmLayout.worker.ts', import.meta.url), { type: 'module' }),
  onlyResized: (last, next) => last.incomes === next.incomes && last.sizes === next.sizes,
};

/** The chart by income's circles for `input`, laid out for the chart's size in pixels. */
export const useSwarmLayout = (input: SwarmInput | null) => useCircleLayout(input, SWARM_LAYOUT);
