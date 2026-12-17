import { colors } from '@/designTokens';
import type { SessionStatus } from '@/libs/flagship/stateSessions';

/**
 * How the session map fills a state for its session status: teal for a
 * legislature that is meeting or about to, gray for one that is done or
 * has no dates. The legend, the tooltip and the panel say the status in
 * words too, so the colors are never the only cue.
 */
export const SESSION_STATUS_FILL: Record<SessionStatus, string> = {
  in_session: colors.primary[600],
  year_round: colors.primary[400],
  upcoming: colors.primary[100],
  adjourned: colors.gray[400],
  no_session: colors.gray[200],
  unknown: colors.gray[200],
};

/** Text over a status fill: white on the darker teals, dark elsewhere. */
export const SESSION_STATUS_INK: Record<SessionStatus, string> = {
  in_session: colors.white,
  year_round: colors.white,
  upcoming: colors.text.primary,
  adjourned: colors.text.primary,
  no_session: colors.text.primary,
  unknown: colors.text.primary,
};

/** The legend's rows, in reading order; no session and no dates share a gray. */
export const LEGEND_STATUSES: SessionStatus[][] = [
  ['in_session'],
  ['year_round'],
  ['upcoming'],
  ['adjourned'],
  ['no_session', 'unknown'],
];
