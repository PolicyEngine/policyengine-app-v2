/**
 * Derived ranking priors for parameter search — no curated lists.
 *
 * Structural prior: read off the path shape (depth, bracket indices).
 * Usage prior: accumulated from live data — parameters that appear in
 * real analyses (the tracker's bill feed today; user telemetry later)
 * rank ahead of never-used siblings.
 */

let usageCounts = new Map<string, number>();

/** Accumulate usage from a live source (e.g. tracker bill provisions). */
export function registerUsagePaths(paths: string[]): void {
  for (const path of paths) {
    usageCounts.set(path, (usageCounts.get(path) ?? 0) + 1);
  }
}

export function resetUsagePaths(): void {
  usageCounts = new Map();
}

export function getUsageCount(path: string): number {
  return usageCounts.get(path) ?? 0;
}

/** Transfer current ranking priors to the background search worker. */
export function snapshotUsageCounts(): Map<string, number> {
  return new Map(usageCounts);
}

export function restoreUsageCounts(counts: Map<string, number>): void {
  usageCounts = new Map(counts);
}

/**
 * Paths search ranks below the law's own parameters, because they set up
 * the simulation rather than the law: behavioural elasticities, uprating
 * forecasts, microdata calibration, take-up rates. A ranking hint only:
 * which parameters are model assumptions, kept apart from the policy
 * editor, is API v1's model-assumption category (see
 * api/publicApi/catalogDynamicParameters), not this pattern.
 */
const LOWER_RANKED_SEARCH_PATTERN =
  /^gov\.(?:simulation|economic_assumptions)\.|\.(?:takeup|take_up)(?:_rate)?(?:\.|$)/;

export function isRankedLowerInSearch(path: string): boolean {
  return LOWER_RANKED_SEARCH_PATTERN.test(path);
}

/**
 * Added to a lower-ranked path's fuzzy score (0 best, 1 worst). Additive,
 * because a multiplier does nothing to an exact match's near-zero score:
 * "capital gains" matches the capital gains index exactly, and the tax
 * should still come first. An assumption still ranks when it is the
 * clearly better match, or when nothing else matches.
 */
export const LOWER_RANKED_SEARCH_OFFSET = 0.25;

/**
 * Added to the fuzzy score of a list of names (such as SNAP's categorical
 * eligibility programs), so an amount or rate that matches as well comes
 * first: "winter fuel payment" means its amounts more often than its list
 * of countries. Additive for the same reason as the offset above, and
 * smaller: a query naming the list still finds it.
 */
export const NAME_LIST_SEARCH_OFFSET = 0.1;

/**
 * Multiplier applied to a fuzzy match score (lower is better): deep and
 * bracketed paths drift down, parameters used in real analyses float up.
 */
export function priorFactor(path: string): number {
  // Gentle structural nudges: enough to break ties between lexically
  // similar entries, not enough to override a clearly better match.
  const depth = path.split('.').length;
  const depthPenalty = 0.02 * Math.max(0, depth - 6);
  const bracketPenalty = path.includes('[') ? 0.06 : 0;
  // Real-world usage is a strong signal: a parameter that appears in
  // actual analyses outranks structural penalties outright.
  const usage = getUsageCount(path);
  const usageBoost = usage > 0 ? Math.min(0.45, 0.3 + 0.05 * Math.log1p(usage)) : 0;
  return 1 + depthPenalty + bracketPenalty - usageBoost;
}

/** Added to a fuzzy match score after the multiplier (see LOWER_RANKED_SEARCH_OFFSET). */
export function priorOffset(path: string): number {
  return isRankedLowerInSearch(path) ? LOWER_RANKED_SEARCH_OFFSET : 0;
}
