import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { IconChevronDown, IconChevronRight, IconPencil } from '@tabler/icons-react';
import { Button } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/** The text of a section's header, title and name alike: "Reform: Untitled reform". */
const HEADER_TEXT: CSSProperties = {
  fontSize: typography.fontSize['2xl'],
  fontWeight: typography.fontWeight.semibold,
  lineHeight: typography.lineHeight.tight,
  fontFamily: typography.fontFamily.primary,
};

/**
 * The name's box: as high as the title's, so that their text lines up,
 * and drawn in, so that it starts a space after the title's colon.
 */
const NAME_BOX: CSSProperties = {
  ...HEADER_TEXT,
  minWidth: 0,
  marginLeft: `-${spacing.xs}`,
  padding: `${spacing.xs} ${spacing.sm}`,
};

/** The white box a section's contents sit in: a list's table, or the household builder. */
export const SECTION_BOX: CSSProperties = {
  border: `1px solid ${colors.border.light}`,
  borderRadius: spacing.radius.feature,
  background: colors.background.primary,
};

/** What a section's name says, and what typing it changes. */
export interface DraftSectionNaming {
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
}

/**
 * The frame of every section of Build ("Reform", "Model assumptions",
 * "Household"): one large title with the section's name, "Reform: Untitled
 * reform", whose arrow opens and closes the section, over what it holds.
 * What still shows while it is closed is the section's to say, with `open`.
 */
export default function DraftSection({
  title,
  naming,
  open,
  onToggle,
  action,
  children,
}: {
  title: string;
  naming: DraftSectionNaming;
  open: boolean;
  onToggle: () => void;
  /** At the right of the header, open or closed: "Load saved". */
  action?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}
    >
      {/* A name too long for the row wraps beside the title. Only where that
          would leave no room for the longest word of any section's empty name,
          "assumptions", it goes under. */}
      <header
        style={{ display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap', gap: spacing.sm }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            // An action leaves the title and the name a phone's width, or takes the next row.
            flex: '1 1 320px',
            minWidth: 0,
          }}
        >
          <SectionTitle id={titleId} title={title} open={open} onToggle={onToggle} />
          <div style={{ display: 'flex', flex: '1 1 190px', minWidth: 0 }}>
            <SectionName {...naming} />
          </div>
        </div>
        {action && (
          <div style={{ display: 'flex', alignItems: 'center', minHeight: 40, marginLeft: 'auto' }}>
            {action}
          </div>
        )}
      </header>
      {children}
    </section>
  );
}

/** A section's title, with the arrow that opens and closes the section. */
function SectionTitle({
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
    <h2 style={{ display: 'flex', flexShrink: 0, margin: 0 }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={`${open ? 'Collapse' : 'Expand'} ${title.toLowerCase()}`}
        className="tw:cursor-pointer tw:rounded-md tw:bg-transparent tw:hover:bg-gray-100 tw:max-sm:min-h-10"
        style={{
          ...HEADER_TEXT,
          display: 'inline-flex',
          alignItems: 'center',
          gap: spacing.xs,
          marginLeft: `-${spacing.xs}`,
          padding: spacing.xs,
          border: '1px solid transparent',
          color: colors.text.primary,
        }}
      >
        <Arrow size={22} aria-hidden style={{ color: colors.text.secondary }} />
        <span>
          <span id={id}>{title}</span>:
        </span>
      </button>
    </h2>
  );
}

/**
 * A section's name: it reads as text with a pencil after it. A click opens
 * it to typing, and Enter, Escape or a click away closes it again.
 */
function SectionName({
  name,
  onRename,
  prompt,
  placeholder,
  inputLabel,
  renameLabel,
  maxLength,
}: DraftSectionNaming) {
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
        // A long name has the rest of the row to be typed in.
        style={{ ...NAME_BOX, flexGrow: 1, width: 240, color: colors.text.primary }}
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
        ...NAME_BOX,
        display: 'inline-flex',
        alignItems: 'center',
        gap: spacing.sm,
        maxWidth: '100%',
        background: 'transparent',
        textAlign: 'left',
        color: named ? colors.text.primary : colors.text.tertiary,
      }}
    >
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{named ? name : prompt}</span>
      <IconPencil
        size={18}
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
