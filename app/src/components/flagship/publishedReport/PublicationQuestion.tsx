import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Text,
} from '@/components/ui';

/** What taking down a public page deletes, and what stays. */
export const TAKE_DOWN_DESCRIPTION =
  'This deletes the public page, with its text and its versions, and its address stops working. The report itself stays.';

/** A question a report's owner answers before something is lost. */
export default function PublicationQuestion({
  open,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  busy = false,
  errorMessage = null,
  onCloseAutoFocus,
}: {
  open: boolean;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** While what it confirms is being sent: its confirmation is disabled; it can still be closed. */
  busy?: boolean;
  /** Why what it confirmed failed, shown in it. */
  errorMessage?: string | null;
  /**
   * Where the focus goes once it closes. By default, Radix gives it back to
   * what had it when it opened, which in Safari, where pressing a button
   * doesn't focus it, is the page's body.
   */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(nowOpen) => !nowOpen && onCancel()}>
      <DialogContent showCloseButton={false} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {errorMessage && (
          <Text role="alert" size="sm" className="tw:text-red-700" style={{ margin: 0 }}>
            {errorMessage}
          </Text>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant="destructive" disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
