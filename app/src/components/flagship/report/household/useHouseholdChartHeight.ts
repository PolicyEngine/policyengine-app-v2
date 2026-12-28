import { useContext } from 'react';
import { PICTURE_CHART_HEIGHT } from '@/components/flagship/chartPicture/PictureFrame';
import { useMobileChartLayout } from '@/contexts/ColumnWidthContext';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { useViewportSize } from '@/hooks/useViewportSize';
import { getClampedChartHeight } from '@/utils/chartUtils';

/** The height of a household result's chart: from the window's, or what a link's picture has for it. */
export function useHouseholdChartHeight(): number {
  const { look } = useContext(ReportLookContext);
  const mobile = useMobileChartLayout();
  const { height: viewportHeight } = useViewportSize();
  return look === 'picture' ? PICTURE_CHART_HEIGHT : getClampedChartHeight(viewportHeight, mobile);
}
