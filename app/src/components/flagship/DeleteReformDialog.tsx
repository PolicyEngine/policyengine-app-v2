import DeleteConfirmationDialog from '@/components/flagship/DeleteConfirmationDialog';

/**
 * The reform detail's "Delete this reform" button, at the foot of the
 * page. A delete cannot be undone, so the button asks first.
 */
export default function DeleteReformDialog({
  name,
  disabled,
  onConfirm,
}: {
  name: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  return (
    <DeleteConfirmationDialog
      name={name}
      confirmLabel="Delete reform"
      triggerLabel="Delete this reform"
      disabled={disabled}
      onConfirm={onConfirm}
    />
  );
}
