import { useState, type CSSProperties, type ReactNode } from 'react';
import { IconChevronDown, IconChevronRight, IconPencil } from '@tabler/icons-react';
import { Button } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/**
 * The header parts Build's sections share ("Reform", "Model assumptions",
 * "Household"): the title that opens and closes the section, the name with
 * a pencil, and the question asked before values nothing saved holds are
 * replaced.
 */

/** The text of a large header, title and name alike: "Reform: Untitled reform". */
const LARGE_TEXT: CSSProperties = {
  fontSize: typography.fontSize['2xl'],
  fontWeight: typography.fontWeight.semibold,
  lineHeight: typography.lineHeight.tight,
};

/**
 * A large name's box: as high as the title's, so that their text lines up,
 * and drawn in, so that it starts a space after the title's colon.
 */
const LARGE_NAME: CSSProperties = {
  ...LARGE_TEXT,
  minWidth: 0,
  marginLeft: `-${spacing.xs}`,
  padding: `${spacing.xs} ${spacing.sm}`,
};

/**
 * The header of the reform's section and the household's: the title and
 * the name as one large title, "Reform: Untitled reform".
 */
export function DraftNamedHeader({
  titleId,
  title,
  open,
  onToggle,
  ...name
}: {
  titleId: string;
  title: string;
  open: boolean;
  onToggle: () => void;
} & Omit<DraftSectionNameProps, 'large'>) {
  return (
    // A name too long for the row wraps beside the title. Only where that
    // would leave it no room for a word, on the narrowest phones, it goes under.
    <header style={{ display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <DraftSectionTitle id={titleId} title={title} open={open} onToggle={onToggle} large />
      <div style={{ display: 'flex', flex: '1 1 170px', minWidth: 0 }}>
        <DraftSectionName {...name} large />
      </div>
    </header>
  );
}

/** A section's title, with the arrow that opens and closes the section. */
export function DraftSectionTitle({
  id,
  title,
  open,
  onToggle,
  large = false,
}: {
  /** The title text's ID, for the section's `aria-labelledby`. */
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  /** As large as the reform's name, with a colon before the name that follows. */
  large?: boolean;
}) {
  const Arrow = open ? IconChevronDown : IconChevronRight;
  return (
    <h2 style={{ margin: 0, ...(large ? { display: 'flex', flexShrink: 0 } : {}) }}>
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
          ...(large ? { ...LARGE_TEXT, padding: spacing.xs, border: '1px solid transparent' } : {}),
        }}
      >
        <Arrow size={large ? 22 : 18} aria-hidden style={{ color: colors.text.secondary }} />
        <span>
          <span id={id}>{title}</span>
          {large && ':'}
        </span>
      </button>
    </h2>
  );
}

interface DraftSectionNameProps {
  name: string;
  /** Given the name as it is typed. */
  onRename: (name: string) => void;
  /** Shown in place of a name while there is none: "Untitled reform". */
  prompt: string;
  /** What an empty field shows: "Name your reform". */
  placeholder: string;
  inputLabel: string;
  renameLabel: string;
  maxLength?: number;
  /** As large as the title before it. */
  large?: boolean;
}

/**
 * A section's name: it reads as text with a pencil after it. A click opens
 * it to typing, and Enter, Escape or a click away closes it again.
 */
export function DraftSectionName({
  name,
  onRename,
  prompt,
  placeholder,
  inputLabel,
  renameLabel,
  maxLength,
  large = false,
}: DraftSectionNameProps) {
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
          // A long name has the rest of the row to be typed in.
          ...(large ? { ...LARGE_NAME, flexGrow: 1 } : {}),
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
        ...(large ? { ...LARGE_NAME, gap: spacing.sm } : {}),
      }}
    >
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{named ? name : prompt}</span>
      <IconPencil
        size={large ? 18 : 14}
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
