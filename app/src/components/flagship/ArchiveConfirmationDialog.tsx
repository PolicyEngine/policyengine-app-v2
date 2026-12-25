import { IconArchive } from '@tabler/icons-react';
import { AlertDialog } from 'radix-ui';
import { Button } from '@/components/ui';

/** The kinds of saved work app v3 archives. */
type ArchivedIngredient = 'reform' | 'dynamic' | 'report';

/**
 * The question's second sentence: what archiving does to each kind. An
 * archived reform or dynamic can't be opened again; an archived report's
 * link still opens, saying it is archived.
 */
const ARCHIVE_CONSEQUENCE: Record<ArchivedIngredient, string> = {
  reform: 'You will not be able to access this reform again.',
  dynamic: 'You will not be able to access this dynamic again.',
  report: 'It will be removed from your library. Its link will remain shareable and accessible.',
};

/**
 * An Archive button that asks first, for app v3's saved work: an archived
 * item is listed nowhere.
 */
export default function ArchiveConfirmationDialog({
  ingredient,
  disabled,
  onConfirm,
  compact = false,
  actionRow = false,
  triggerLabel = 'Archive',
  open,
  onOpenChange,
}: {
  /** The kind of item, as the question names it. */
  ingredient: ArchivedIngredient;
  disabled?: boolean;
  onConfirm: () => void;
  /** A small, borderless Archive button, for a row of a list. */
  compact?: boolean;
  /** A small Archive button among a page's other actions, as a report's are. */
  actionRow?: boolean;
  /** The button's own words: "Archive" unless it names what it archives. */
  triggerLabel?: string;
  /**
   * Whether the question is open, for a page that draws the button in
   * another place when its layout changes, so the question stays open
   * across the move. Left out, the question keeps its own state.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const small = compact || actionRow;
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Trigger asChild>
        <Button
          size={small ? 'sm' : 'default'}
          variant={compact ? 'ghost' : actionRow ? 'secondary' : 'outline'}
          disabled={disabled}
        >
          <IconArchive size={small ? 14 : 16} aria-hidden />
          {triggerLabel}
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="tw:fixed tw:inset-0 tw:z-50 tw:bg-black/50" />
        <AlertDialog.Content className="tw:bg-background tw:fixed tw:top-[50%] tw:left-[50%] tw:z-50 tw:grid tw:w-full tw:max-w-[calc(100%-2rem)] tw:translate-x-[-50%] tw:translate-y-[-50%] tw:gap-4 tw:rounded-lg tw:border tw:p-6 tw:shadow-lg tw:outline-none tw:sm:max-w-[28rem]">
          <AlertDialog.Title className="tw:text-lg tw:leading-snug tw:font-semibold">
            Archive this {ingredient}?
          </AlertDialog.Title>
          <AlertDialog.Description className="tw:text-muted-foreground tw:text-sm">
            {ARCHIVE_CONSEQUENCE[ingredient]}
          </AlertDialog.Description>
          <div className="tw:flex tw:flex-col-reverse tw:gap-2 tw:sm:flex-row tw:sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="outline">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="destructive" onClick={onConfirm}>
                Archive
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
