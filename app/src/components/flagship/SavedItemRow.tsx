import { useState, type ComponentProps, type ReactNode } from 'react';
import { IconPencil } from '@tabler/icons-react';
import ArchiveConfirmationDialog from '@/components/flagship/ArchiveConfirmationDialog';
import DeleteConfirmationDialog from '@/components/flagship/DeleteConfirmationDialog';
import { SkeletonLine, SkeletonRegion } from '@/components/flagship/states';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/**
 * How a row takes its item away, after asking: a saved household is
 * deleted; a saved reform or dynamic is archived, with the question every
 * archive asks (F3 · 3), and is listed nowhere after.
 */
export type SavedItemRemoval =
  | {
      kind: 'delete';
      /** The button that deletes, in the question: "Delete household". */
      confirmLabel: string;
      onConfirm: () => void;
    }
  | {
      kind: 'archive';
      ingredient: ComponentProps<typeof ArchiveConfirmationDialog>['ingredient'];
      onConfirm: () => void;
    };

/**
 * One row of v3's saved work, the same for every saved item a report is
 * made from: a saved household, a saved reform and a saved dynamic. The
 * row holds the item's name and a line about it, Rename, and a Delete or
 * an Archive that asks first; a row that is no saved item, such as Your
 * library's "Current law", has neither. A row that opens the item's own page
 * does so from its name and line.
 */
export default function SavedItemRow({
  name,
  description,
  badge,
  onOpen,
  onRename,
  removal,
  busy = false,
}: {
  name: string;
  /** Under the name: what the item is, such as "Married · 2 children". */
  description: ReactNode;
  /** Beside the name, such as the state of a reform's latest report. */
  badge?: ReactNode;
  /** Opens the item's own page. Without it, the name is plain text. */
  onOpen?: () => void;
  /** Opens the caller's rename dialog for the item. Without it, there is no Rename. */
  onRename?: () => void;
  /** Delete or Archive, the row's last button. Without it, there is neither. */
  removal?: SavedItemRemoval;
  /** A delete or archive is under way: Rename and the last button wait for it. */
  busy?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const label = (
    <>
      <span
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: spacing.sm,
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text.primary,
          overflowWrap: 'anywhere',
        }}
      >
        {name}
        {badge}
      </span>
      <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
        {description}
      </span>
    </>
  );
  return (
    <li
      aria-label={name}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: spacing.md,
        padding: `${spacing.md} ${spacing.lg}`,
        border: `1px solid ${hovered ? colors.primary[500] : colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
        transition: 'border-color 120ms',
      }}
    >
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minWidth: 0,
            padding: 0,
            border: 'none',
            background: 'none',
            textAlign: 'left',
            cursor: 'pointer',
            fontFamily: typography.fontFamily.primary,
          }}
        >
          {label}
        </button>
      ) : (
        <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          {label}
        </span>
      )}
      {(onRename || removal) && (
        <span style={{ display: 'flex', gap: spacing.xs }}>
          {onRename && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={onRename}>
              <IconPencil size={14} aria-hidden />
              Rename
            </Button>
          )}
          {removal?.kind === 'delete' && (
            <DeleteConfirmationDialog
              compact
              name={name}
              confirmLabel={removal.confirmLabel}
              disabled={busy}
              onConfirm={removal.onConfirm}
            />
          )}
          {removal?.kind === 'archive' && (
            <ArchiveConfirmationDialog
              compact
              ingredient={removal.ingredient}
              disabled={busy}
              onConfirm={removal.onConfirm}
            />
          )}
        </span>
      )}
    </li>
  );
}

/**
 * Which item a list's last delete or archive failed on. A delete says why;
 * an archive asks for another try, as an archive's failure does everywhere.
 */
export type SavedItemRemovalFailure =
  | { kind: 'delete'; name: string; reason: string }
  | { kind: 'archive'; name: string };

/**
 * A list of saved items' rows, and above it, after a delete or archive
 * failed, which item it failed on.
 */
export function SavedItemList({
  removalFailure,
  children,
}: {
  removalFailure?: SavedItemRemovalFailure | null;
  children: ReactNode;
}) {
  return (
    <>
      {removalFailure && (
        <Text
          role="alert"
          style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.error }}
        >
          {removalFailure.kind === 'delete'
            ? `“${removalFailure.name}” could not be deleted. ${removalFailure.reason}`
            : `“${removalFailure.name}” could not be archived. Try again.`}
        </Text>
      )}
      <ul
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.sm,
          margin: 0,
          padding: 0,
          listStyle: 'none',
        }}
      >
        {children}
      </ul>
    </>
  );
}

/** Saved items' rows still on their way: one placeholder per row, in the row's own frame. */
export function SavedItemListSkeleton({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <SkeletonRegion
      label={label}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: spacing.xs,
            padding: `${spacing.md} ${spacing.lg}`,
            border: `1px solid ${colors.border.light}`,
            borderRadius: spacing.radius.container,
            background: colors.background.primary,
          }}
        >
          <SkeletonLine width="30%" height={14} />
          <SkeletonLine width="20%" height={12} />
        </div>
      ))}
    </SkeletonRegion>
  );
}
