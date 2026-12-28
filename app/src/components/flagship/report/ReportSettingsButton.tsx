import { IconSettings } from '@tabler/icons-react';
import LinkHouseholdsSwitch from '@/components/flagship/report/household/LinkHouseholdsSwitch';
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui';

interface ReportSettingsButtonProps {
  /**
   * The owner's user-report association; null when the reader doesn't own
   * the report, or it is saved only in this browser.
   */
  userReportId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * "Report settings", in the row of buttons on a society-wide report's
 * cover, for its owner: opens the settings of their saved report. Each
 * setting saves by itself, at once. Nothing shows for anyone else.
 *
 * The page holds whether they are open, because it draws its cover anew
 * once a calculating report's results arrive. A change that fails after
 * they were closed opens them again, with the reason.
 */
export default function ReportSettingsButton({
  userReportId,
  open,
  onOpenChange,
}: ReportSettingsButtonProps) {
  if (!userReportId) {
    return null;
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          <IconSettings aria-hidden />
          Report settings
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Report settings</DialogTitle>
        </DialogHeader>
        <LinkHouseholdsSwitch userReportId={userReportId} onSaveFailed={() => onOpenChange(true)} />
      </DialogContent>
    </Dialog>
  );
}
