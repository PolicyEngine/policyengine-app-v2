import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui';

interface CopyHouseholdIntoYearDialogProps {
  open: boolean;
  /** The saved household's name, as the picker shows it. */
  householdName: string;
  /** The year the household is set up for (four digits). */
  householdYear: string;
  /** The year the report calculates (four digits). */
  reportYear: string;
  /** The copy is being added: neither button can be clicked, and the dialog stays open. */
  isAdding?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Asks before a household set up for a year other than the report's is
 * used in it: the report's Household tab, adding a saved household, and
 * Build's household section. Confirming uses a copy of the household with
 * its values moved into the report's year, which API v2 creates for the
 * tab and the household editor (`copyHouseholdToYear`) makes in Build;
 * the saved household stays as it is.
 */
export default function CopyHouseholdIntoYearDialog({
  open,
  householdName,
  householdYear,
  reportYear,
  isAdding = false,
  onConfirm,
  onCancel,
}: CopyHouseholdIntoYearDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && !isAdding && onCancel()}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Use this household in {reportYear}?</DialogTitle>
          <DialogDescription>
            {`"${householdName}" is set up for ${householdYear}. This report calculates ${reportYear}, so PolicyEngine will create a duplicate household, copying the household's values from ${householdYear} to ${reportYear}.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={isAdding}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={isAdding}>
            Add a copy for {reportYear}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
