import { layoutDistricts, type DistrictLayoutInput } from './districtLayout';

/**
 * Lays out the chart of households by district off the page's own thread, as
 * `swarmLayout.worker` does the chart by income.
 */
self.onmessage = ({ data }: MessageEvent<DistrictLayoutInput>) => {
  const circles = layoutDistricts(data);
  self.postMessage(circles, {
    transfer: [circles.x.buffer, circles.y.buffer, circles.radius.buffer],
  });
};
