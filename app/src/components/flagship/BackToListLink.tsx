import type { ReactNode } from 'react';
import { IconArrowLeft } from '@tabler/icons-react';
import { colors, spacing, typography } from '@/designTokens';

/**
 * The way back from a saved item's own page to the list it was opened
 * from, above the item's name: "All reforms", "All households".
 */
export default function BackToListLink({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tw:max-sm:min-h-10"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: spacing.xs,
        border: 'none',
        background: 'none',
        padding: 0,
        cursor: 'pointer',
        fontSize: typography.fontSize.sm,
        fontFamily: typography.fontFamily.primary,
        color: colors.text.secondary,
        alignSelf: 'flex-start',
      }}
    >
      <IconArrowLeft size={14} />
      {children}
    </button>
  );
}
