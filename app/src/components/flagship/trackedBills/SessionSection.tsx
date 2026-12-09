import type { ReactNode } from 'react';
import { IconChevronDown } from '@tabler/icons-react';
import { colors, spacing, typography } from '@/designTokens';

interface SessionSectionProps {
  /** A stable id for the section's header and region, e.g. "session-2027". */
  id: string;
  label: string;
  /** The section's published bills. */
  count: number;
  open: boolean;
  onToggle: () => void;
  /** The section's content, rendered only while it is open. */
  children: ReactNode;
}

/**
 * One session's section on the Tracked bills page: a heading that opens
 * and closes it (a disclosure button with aria-expanded) and the region
 * it controls.
 */
export default function SessionSection({
  id,
  label,
  count,
  open,
  onToggle,
  children,
}: SessionSectionProps) {
  const buttonId = `${id}-header`;
  const regionId = `${id}-content`;
  return (
    <section style={{ borderBottom: `1px solid ${colors.border.light}` }}>
      <h2 style={{ margin: 0 }}>
        <button
          type="button"
          id={buttonId}
          aria-expanded={open}
          aria-controls={regionId}
          onClick={onToggle}
          className="tw:max-sm:min-h-12"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: spacing.sm,
            width: '100%',
            padding: `${spacing.lg} 0`,
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            textAlign: 'left',
            fontFamily: typography.fontFamily.primary,
            fontSize: typography.fontSize.lg,
            fontWeight: typography.fontWeight.semibold,
            color: colors.text.primary,
          }}
        >
          <IconChevronDown
            size={18}
            aria-hidden
            style={{
              flexShrink: 0,
              color: colors.text.secondary,
              transform: open ? undefined : 'rotate(-90deg)',
              transition: 'transform 160ms ease',
            }}
          />
          <span style={{ flex: 1 }}>{label}</span>
          <span
            style={{
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.normal,
              color: colors.text.secondary,
              whiteSpace: 'nowrap',
            }}
          >
            {count} {count === 1 ? 'bill' : 'bills'}
          </span>
        </button>
      </h2>
      <div
        id={regionId}
        role="region"
        aria-labelledby={buttonId}
        hidden={!open}
        style={{ paddingBottom: open ? spacing.xl : 0 }}
      >
        {open && children}
      </div>
    </section>
  );
}
