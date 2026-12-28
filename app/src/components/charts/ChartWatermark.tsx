import { useContext } from 'react';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { RECHARTS_WATERMARK } from '@/utils/chartUtils';

/**
 * PolicyEngine logo watermark for Recharts charts.
 * Renders a right-aligned logo image below the chart; on a published report's
 * page and in a link's picture nothing, because the frame around the chart has
 * the mark there.
 */
export function ChartWatermark() {
  const { look } = useContext(ReportLookContext);
  if (look !== 'app') {
    return null;
  }
  return (
    <img
      src={RECHARTS_WATERMARK.src}
      alt=""
      style={{
        display: 'block',
        marginLeft: 'auto',
        width: RECHARTS_WATERMARK.width,
        opacity: RECHARTS_WATERMARK.opacity,
      }}
    />
  );
}
