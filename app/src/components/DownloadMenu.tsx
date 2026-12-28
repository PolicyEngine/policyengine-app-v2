import { useId } from 'react';
import { IconDownload } from '@tabler/icons-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui';

export interface Download {
  label: string;
  onDownload: () => void;
  /**
   * Why the file can't be saved yet (its labels are loading, or failed to):
   * the item shows, greyed, with this as its tooltip.
   */
  unavailableReason?: string;
}

interface DownloadMenuProps {
  /** The button's name and tooltip. */
  label: string;
  downloads: Download[];
  disabled?: boolean;
}

/** An icon button that opens a menu of the files a chart or map can be saved as. */
export function DownloadMenu({ label, downloads, disabled }: DownloadMenuProps) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label={label}
              className="tw:shrink-0"
            >
              <IconDownload size={18} />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        {/* Above, because it opens again once the menu closes, and other buttons are to its left. */}
        <TooltipContent side="top">{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="tw:w-40">
        {downloads.map((download) => (
          <DownloadItem key={download.label} {...download} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * One file of the menu. While it can't be saved yet it can still be reached
 * (aria-disabled, not disabled), so its tooltip opens, and the reason is also
 * its description. The same item then becomes ready, so it keeps the focus.
 */
function DownloadItem({ label, onDownload, unavailableReason }: Download) {
  const reasonId = useId();
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuItem
            aria-disabled={unavailableReason ? true : undefined}
            aria-describedby={unavailableReason ? reasonId : undefined}
            className={unavailableReason ? 'tw:opacity-50' : undefined}
            onSelect={(event) => {
              if (unavailableReason) {
                event.preventDefault();
                return;
              }
              onDownload();
            }}
          >
            {label}
          </DropdownMenuItem>
        </TooltipTrigger>
        {unavailableReason && <TooltipContent side="left">{unavailableReason}</TooltipContent>}
      </Tooltip>
      {unavailableReason && (
        <span id={reasonId} hidden>
          {unavailableReason}
        </span>
      )}
    </>
  );
}
