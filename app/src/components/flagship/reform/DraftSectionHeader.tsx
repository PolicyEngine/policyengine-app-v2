import { useState, type ReactNode } from 'react';
import { IconChevronDown, IconChevronRight, IconPencil } from '@tabler/icons-react';
import { Button } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/**
 * The header parts Build's sections under the reform share ("Model
 * assumptions", "Household"): the title that opens and closes the section,
 * the name with a pencil, and the question asked before values nothing
 * saved holds are replaced.
 */

/** A section's title, with the arrow that opens and closes the section. */
export function DraftSectionTitle({
  id,
  title,
  open,
  onToggle,
}: {
  /** The title text's ID, for the section's `aria-labelledby`. */
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
}) {
  const Arrow = open ? IconChevronDown : IconChevronRight;
  return (
    <h2 style={{ margin: 0 }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={`${open ? 'Collapse' : 'Expand'} ${title.toLowerCase()}`}
        className="tw:cursor-pointer tw:rounded-md tw:bg-transparent tw:hover:bg-gray-100 tw:max-sm:min-h-10"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: spacing.xs,
          marginLeft: `-${spacing.xs}`,
          padding: `2px ${spacing.xs}`,
          border: 'none',
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.semibold,
          fontFamily: typography.fontFamily.primary,
          color: colors.text.primary,
        }}
      >
        <Arrow size={18} aria-hidden style={{ color: colors.text.secondary }} />
        <span id={id}>{title}</span>
      </button>
    </h2>
  );
}

/**
 * A section's name, as the reform's title takes its own: the name with a
 * pencil after it, opened to typing by a click.
 */
export function DraftSectionName({
  name,
  onRename,
  prompt,
  placeholder,
  inputLabel,
  renameLabel,
  maxLength,
}: {
  name: string;
  /** Given the name as it is typed. */
  onRename: (name: string) => void;
  /** Shown in place of a name while there is none: "Name these assumptions". */
  prompt: string;
  /** What an empty field shows: the name it is saved under without one. */
  placeholder: string;
  inputLabel: string;
  renameLabel: string;
  maxLength: number;
}) {
  const [editing, setEditing] = useState(false);
  const named = name.trim().length > 0;

  if (editing) {
    return (
      <input
        // Opened by the reader's click: the cursor goes straight to the name.
        autoFocus
        value={name}
        maxLength={maxLength}
        onChange={(event) => onRename(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.currentTarget.blur();
          }
        }}
        placeholder={placeholder}
        aria-label={inputLabel}
        className="tw:rounded-md tw:border tw:border-primary-500 tw:bg-white tw:focus:outline-none"
        style={{
          width: 240,
          maxWidth: '100%',
          padding: `2px ${spacing.sm}`,
          fontSize: typography.fontSize.sm,
          fontFamily: typography.fontFamily.primary,
          color: colors.text.primary,
        }}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label={renameLabel}
      title={renameLabel}
      className="tw:group tw:cursor-pointer tw:rounded-md tw:border tw:border-transparent tw:hover:border-border-light tw:max-sm:min-h-10"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: spacing.xs,
        maxWidth: '100%',
        padding: `2px ${spacing.sm}`,
        background: 'transparent',
        textAlign: 'left',
        fontSize: typography.fontSize.sm,
        fontFamily: typography.fontFamily.primary,
        color: named ? colors.text.primary : colors.text.tertiary,
      }}
    >
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{named ? name : prompt}</span>
      <IconPencil
        size={14}
        aria-hidden
        className="tw:shrink-0 tw:text-gray-500 tw:group-hover:text-primary-700"
      />
    </button>
  );
}

/** Asks before values nothing saved holds are replaced. */
export function ReplaceUnsavedQuestion({
  children,
  replaceLabel,
  keepLabel,
  onReplace,
  onKeep,
}: {
  /** What would be lost, and what would replace it. */
  children: ReactNode;
  replaceLabel: string;
  keepLabel: string;
  onReplace: () => void;
  onKeep: () => void;
}) {
  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: spacing.sm,
        fontSize: typography.fontSize.sm,
        color: colors.text.primary,
      }}
    >
      <span>{children}</span>
      <Button size="sm" onClick={onReplace}>
        {replaceLabel}
      </Button>
      <Button size="sm" variant="outline" onClick={onKeep}>
        {keepLabel}
      </Button>
    </div>
  );
}
