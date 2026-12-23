import { useId, useState, type ReactNode } from 'react';
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react';
import { colors, spacing, typography } from '@/designTokens';

interface PublicationSectionProps {
  /** The section's heading: "Authors", "Tags" or "Cover image". */
  label: string;
  /** Shown at the right of the heading, open or closed. */
  summary?: ReactNode;
  /** Shown under the heading, open or closed. */
  closedContent?: ReactNode;
  /** Draws what the section holds while it is open. */
  children: (contentId: string) => ReactNode;
  /** Whether it is open, for a section its page opens itself; without it, the section keeps its own. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * An expandable section of the settings, as app v3's panels draw one
 * (Anthony's request of 2026-12-22, for the authors and tags, then the
 * cover image): a heading that opens and closes it, with a chevron that
 * points right while it is closed and down while it is open. It starts
 * closed. It draws the rule above it; the list that holds the sections
 * draws the one below the last. Its heading darkens to gray-200 on hover,
 * as the settings panel is gray-100; its resting background is a class,
 * since an inline one would override the hover class.
 */
export default function PublicationSection({
  label,
  summary,
  closedContent,
  children,
  open: openFromPage,
  onOpenChange,
}: PublicationSectionProps) {
  const idPrefix = useId();
  const headingId = `${idPrefix}-heading`;
  const contentId = `${idPrefix}-content`;
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openFromPage ?? ownOpen;
  const toggle = () => {
    if (openFromPage === undefined) {
      setOwnOpen(!open);
    }
    onOpenChange?.(!open);
  };
  const Chevron = open ? IconChevronDown : IconChevronRight;

  return (
    <section
      aria-labelledby={headingId}
      style={{ borderTop: `1px solid ${colors.border.light}`, paddingBottom: spacing.sm }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          paddingTop: spacing.sm,
        }}
      >
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={open ? contentId : undefined}
          className="tw:cursor-pointer tw:rounded-md tw:bg-transparent tw:hover:bg-gray-200 tw:max-sm:min-h-10"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: spacing.xs,
            marginLeft: `-${spacing.xs}`,
            padding: `2px ${spacing.xs}`,
            border: 'none',
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.semibold,
            fontFamily: typography.fontFamily.primary,
            color: colors.text.primary,
          }}
        >
          <Chevron size={16} aria-hidden style={{ color: colors.text.secondary }} />
          <span id={headingId}>{label}</span>
        </button>
        {summary && (
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            {summary}
          </span>
        )}
      </div>
      {closedContent}
      {open && children(contentId)}
    </section>
  );
}
