import { layoutChanges, type ChangeLayoutInput } from './changeLayout';

/**
 * Lays out the chart of households by change in net income off the page's own
 * thread, as `swarmLayout.worker` does the chart by income.
 */
self.onmessage = ({ data }: MessageEvent<ChangeLayoutInput>) => {
  const circles = layoutChanges(data);
  self.postMessage(circles, {
    transfer: [circles.x.buffer, circles.y.buffer, circles.radius.buffer],
  });
};
