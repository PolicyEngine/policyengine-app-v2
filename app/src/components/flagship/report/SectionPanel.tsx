import type { ReactNode } from 'react';
import { colors, spacing, typography } from '@/designTokens';

/** The bordered box a breakdown's panel and notes sit in when there are no maps to draw. */
export default function SectionPanel({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
      }}
    >
      {children}
    </div>
  );
}

/** A note in or beside a SectionPanel. */
export const SECTION_NOTE_STYLE = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;
