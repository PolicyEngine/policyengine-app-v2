import { useContext } from 'react';
import { ReportLookContext } from '@/contexts/ReportLookContext';

/**
 * Whether a chart's bars and lines are drawn growing, for Recharts'
 * `isAnimationActive`. In a link's picture they aren't: Recharts adds a bar's
 * label only once it has stopped growing, after a picture could be taken.
 */
export function useChartAnimation(): 'auto' | false {
  const { look } = useContext(ReportLookContext);
  return look === 'picture' ? false : 'auto';
}
