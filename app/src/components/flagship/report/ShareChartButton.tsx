import { useState } from 'react';
import { IconShare } from '@tabler/icons-react';
import SharePanel from '@/components/flagship/report/SharePanel';
import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { reportOffering, useSharedChartPage } from '@/contexts/SharedChartContext';
import { cn } from '@/lib/utils';
import {
  chartPicturePath,
  sharedChartLink,
  sharedChartTitle,
  type SharedChart,
} from '@/libs/flagship/sharedCharts';

/** A chart on the page: which one, and where its switches are now. */
export type ShownChart = Pick<SharedChart, 'card' | 'positions'>;

/**
 * "Share" for one chart of the report on the page, for anyone who has the
 * report open. Nothing on a page with no report to share, or for a chart
 * that the report doesn't have.
 */
export default function ShareChartButton({
  card,
  positions,
  className,
}: ShownChart & {
  /** Places the button in its card. */
  className?: string;
}) {
  const page = useSharedChartPage();
  const [open, setOpen] = useState(false);
  if (!page) {
    return null;
  }
  const chart: SharedChart = { card, positions, year: page.shownYear };
  const report = reportOffering(page, chart);
  if (!report) {
    return null;
  }
  const { countryId, link, linkRunId, runId, reportName, details } = page;
  const chartTitle = sharedChartTitle(report, chart);
  return (
    // Left out of the chart's own downloads.
    <span data-export-exclude className={cn('tw:inline-flex tw:shrink-0', className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Share" onClick={() => setOpen(true)}>
            <IconShare size={18} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Share</TooltipContent>
      </Tooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="tw:sm:max-w-[36rem]"
          style={{ maxHeight: 'calc(100dvh - 48px)', overflowY: 'auto' }}
        >
          <DialogTitle>Share</DialogTitle>
          <SharePanel
            chartTitle={chartTitle}
            picturePath={chartPicturePath({ countryId, reportId: report.id, runId, chart })}
            url={sharedChartLink({
              origin: window.location.origin,
              countryId,
              link,
              runId: linkRunId,
              chart,
            })}
            title={`${chartTitle}: ${reportName}`}
            summary={details}
          />
        </DialogContent>
      </Dialog>
    </span>
  );
}
