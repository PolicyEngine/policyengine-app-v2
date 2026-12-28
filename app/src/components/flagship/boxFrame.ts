import { colors, spacing } from '@/designTokens';

/**
 * The frame of a box on app v3's saved-item pages: a light 1px border, 8px
 * corners and a white fill. A saved reform's "Create a report for this
 * reform" box has it, and so has each group of a grouped table, such as a
 * saved household's people (Anthony, 2026-12-28, comparing the two pages:
 * "I think we want to bring over more styling").
 */
export const BOX_FRAME = {
  border: `1px solid ${colors.border.light}`,
  borderRadius: spacing.radius.container,
  background: colors.background.primary,
} as const;

/** The space inside such a box, between its frame and what it holds. */
export const BOX_INSET = spacing.lg;
