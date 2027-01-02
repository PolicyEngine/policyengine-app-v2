/**
 * Feature flags for in-progress product work.
 *
 * App v3 is the app in every country, with no flag. The one flag here is
 * Explore's.
 */

const EXPLORE_STORAGE_KEY = 'pe-explore';

/**
 * Whether the localStorage override may turn Explore on. Off unless the
 * deployment opts in (NEXT_PUBLIC_EXPLORE_OVERRIDE=allow) or in dev, so a
 * production build has no runtime activation path: the build flag is the
 * only switch.
 */
function isOverrideAllowed(): boolean {
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV === true) {
    return true;
  }
  if (typeof process !== 'undefined') {
    if (process.env?.NEXT_PUBLIC_EXPLORE_OVERRIDE === 'allow') {
      return true;
    }
    if (process.env?.NODE_ENV === 'development') {
      return true;
    }
  }
  return false;
}

/**
 * The Explore build flag. Next.js inlines `process.env.NEXT_PUBLIC_*`
 * only when written out in full, without optional chaining, so it is
 * read that way here; the try covers builds with no `process` (Vite).
 */
function exploreEnvValue(): string | undefined {
  try {
    return process.env.NEXT_PUBLIC_EXPLORE;
  } catch {
    return undefined;
  }
}

/**
 * The v3 Explore page (current-law figures on a map, before a reform),
 * US only. Off unless the build sets NEXT_PUBLIC_EXPLORE=true, or, where
 * the override is allowed (see isOverrideAllowed), localStorage
 * `pe-explore` is "on". With it on, the top bar lists Explore first and
 * Build keeps its place. The build flag also sends `/us` to Explore (see
 * calculator-app/next.config.ts); the override cannot, since the server
 * answers that address.
 */
export function isExploreEnabled(countryId?: string): boolean {
  if (countryId !== undefined && countryId !== 'us') {
    return false;
  }
  if (exploreEnvValue() === 'true') {
    return true;
  }
  if (!isOverrideAllowed()) {
    return false;
  }
  try {
    return localStorage.getItem(EXPLORE_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

/** Turns the Explore override on or off in this browser. */
export function setExploreEnabled(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(EXPLORE_STORAGE_KEY, 'on');
    } else {
      localStorage.removeItem(EXPLORE_STORAGE_KEY);
    }
  } catch {
    // localStorage unavailable — nothing to persist
  }
}
