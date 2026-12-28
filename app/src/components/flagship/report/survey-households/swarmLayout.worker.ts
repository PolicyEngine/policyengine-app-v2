import { layoutSwarm, type SwarmInput } from './swarmLayout';

/**
 * Lays out the chart of households by net income off the page's own thread,
 * which stacks tens of thousands of circles: on a phone that takes long
 * enough for the page to stop answering taps (useSwarmLayout).
 */
self.onmessage = ({ data }: MessageEvent<SwarmInput>) => {
  const circles = layoutSwarm(data);
  self.postMessage(circles, {
    transfer: [circles.x.buffer, circles.y.buffer, circles.radius.buffer],
  });
};
