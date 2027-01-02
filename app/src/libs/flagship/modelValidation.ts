/**
 * Model track record: which scorecard programs a reform touches, and
 * the compact comparison rows the calculator's /api/model-validation
 * route serves for them (PolicyEngine vs external analyses, from the
 * PolicyEngine scorecard).
 *
 * The join is the model variable name, the same walk calibration does:
 * a reform's parameter paths reach a set of variables in the traced
 * dependency map, and every scorecard row names the variables its
 * PolicyEngine value was computed from. Depth is the ring: a program
 * whose output reads the parameter directly is primary context, one a
 * few formula steps away is the mechanism, deeper is the tax-benefit
 * system echoing the change.
 */

import { CalibrationRing, ringForDepth } from '@/libs/flagship/calibrationMatching';
import { relevantComparisons } from '@/libs/flagship/comparisonRelevance';
import {
  DEFAULT_MAX_DEPTH,
  loadParameterDependencies,
  ReachedVariable,
  readersOfPath,
  variablesReachedByPaths,
} from '@/libs/flagship/parameterDependencies';

export interface ModelValidationRow {
  source: string;
  /** The external source's name and page, when the scorecard knows them. */
  sourceName?: string | null;
  sourceUrl?: string | null;
  program: string;
  metric: string;
  period: string | null;
  status: 'comparable' | 'constructed';
  unitConcept: string | null;
  externalValue: number;
  peValue: number;
  ratio: number;
  /** True when the dataset was not calibrated to this comparison. */
  heldOut: boolean;
  /** The model variables the PolicyEngine value was computed from. */
  policyengineVariables: string[];
  pePeriod?: string | null;
  construction?: string | null;
  calibrationBasis?: string | null;
  diagnosis?: string | null;
  notes?: string[];
  engineVersion?: string | null;
  dataBundle?: string | null;
}

export const SCORECARD_URL = 'https://www.policyengine.org/scorecard';
/** The scorecard's comparison table and its sources-and-method page. */
export const SCORECARD_COMPARISON_URL = `${SCORECARD_URL}?view=scorecard`;
export const SCORECARD_METHOD_URL = `${SCORECARD_URL}?view=about`;

/**
 * Where an entry sits on the scorecard: its comparison table
 * ("scorecard", the comparison.json rows) or its registry of published
 * claims ("validation", the populations feed, baseline claims included).
 */
export type ScorecardView = 'scorecard' | 'validation';

/**
 * The closest link the scorecard has to one entry: the view that lists
 * it, in the entry's country. The scorecard's URL carries only `view` and
 * `country` (US is its default and stays out); it has no address for a
 * single entry, so the reader finds the row in that view.
 */
export function scorecardEntryUrl(view: ScorecardView, country?: string | null): string {
  const params = new URLSearchParams({ view });
  const code = country?.toLowerCase();
  if (code && code !== 'us') {
    params.set('country', code);
  }
  return `${SCORECARD_URL}?${params}`;
}

export const PROGRAM_LABELS: Record<string, string> = {
  snap: 'SNAP',
  wic: 'WIC',
  tanf: 'TANF',
  ssi: 'SSI',
  liheap: 'LIHEAP',
  ccdf: 'CCDF',
  eitc: 'EITC',
  ctc_refund: 'Refundable CTC',
  housing: 'Housing assistance',
  spm_poverty: 'SPM poverty',
};

export const METRIC_LABELS: Record<string, string> = {
  eligible_count: 'Eligible people',
  eligibility_rate: 'Eligibility rate',
  participant_count: 'Participants',
  participation_rate: 'Participation rate',
  participation_gap_count: 'Eligible non-participants',
  benefit_total: 'Total benefits',
  average_benefit: 'Average benefit',
  poverty_rate: 'Poverty rate',
  poverty_rate_fullpart: 'Poverty rate at full participation',
  poverty_count_change_fullpart: 'People lifted out of poverty at full participation',
  poverty_rate_relative_change_fullpart: 'Poverty rate change at full participation',
};

export interface ScorecardProgramMatch {
  program: string;
  /** The nearest reached variable the program's rows were computed from. */
  variable: string;
  depth: number;
  ring: CalibrationRing;
}

export interface ScorecardMatches {
  /** The model version the dependency map was traced from. */
  modelVersion: string;
  /** Variables the reform reaches, measured by the scorecard or not. */
  reachedCount: number;
  /** Programs the reform moves, nearest first. */
  programs: ScorecardProgramMatch[];
  /** Comparison rows grouped in program order. */
  rows: ModelValidationRow[];
}

/**
 * Group scorecard rows under the programs they measure, each program at
 * the depth of the nearest reached variable its rows were computed from.
 * Nearest program first; rows follow program order, keeping the route's
 * order within a program (held-out comparisons lead).
 */
export function summarizeScorecardPrograms(
  reached: ReachedVariable[],
  rows: ModelValidationRow[]
): { programs: ScorecardProgramMatch[]; rows: ModelValidationRow[] } {
  const depthOf = new Map(reached.map((entry) => [entry.variable, entry]));
  const programs = new Map<string, ScorecardProgramMatch>();
  for (const row of rows) {
    for (const variable of row.policyengineVariables) {
      const entry = depthOf.get(variable);
      if (!entry) {
        continue;
      }
      const current = programs.get(row.program);
      if (!current || entry.depth < current.depth) {
        programs.set(row.program, {
          program: row.program,
          variable,
          depth: entry.depth,
          ring: ringForDepth(entry.depth),
        });
      }
    }
  }
  const ordered = [...programs.values()].sort(
    (a, b) => a.depth - b.depth || a.program.localeCompare(b.program)
  );
  const rank = new Map(ordered.map((match, index) => [match.program, index]));
  return {
    programs: ordered,
    rows: rows
      .filter((row) => rank.has(row.program))
      .sort((a, b) => rank.get(a.program)! - rank.get(b.program)!),
  };
}

/**
 * Fetches comparison rows computed from any of `variables`. Returns null
 * when the route is unavailable (outside calculator-app, as in Storybook, or
 * the scorecard unreachable) so callers can render an honest note.
 */
export async function fetchModelValidation(
  variables: string[]
): Promise<ModelValidationRow[] | null> {
  if (variables.length === 0) {
    return [];
  }
  try {
    const response = await fetch('/api/model-validation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables }),
    });
    if (!response.ok) {
      return null;
    }
    const payload = await response.json();
    return Array.isArray(payload?.rows) ? payload.rows : [];
  } catch {
    return null;
  }
}

/**
 * The scorecard matches for a reform: the programs whose comparison rows
 * were computed from variables its paths reach (to `maxDepth`), kept to
 * the programs the reform changes, with the rows. The rows are all
 * national, so the report's region does not narrow them. Null when either
 * the map or the scorecard is unavailable.
 */
export async function scorecardMatchesForPaths(
  paths: string[],
  maxDepth: number = DEFAULT_MAX_DEPTH
): Promise<ScorecardMatches | null> {
  let map;
  try {
    map = await loadParameterDependencies('us');
  } catch {
    return null;
  }
  const reached = variablesReachedByPaths(paths, map, maxDepth);
  const fetched = await fetchModelValidation(reached.map((entry) => entry.variable));
  if (fetched === null) {
    return null;
  }
  const changed = relevantComparisons(
    fetched.map((row) => ({ program: row.program, geography: 'US', row })),
    {
      countryId: 'us',
      paths,
      readers: Object.fromEntries(paths.map((path) => [path, readersOfPath(path, map)])),
      region: 'us',
    }
  ).map((entry) => entry.row);
  return {
    modelVersion: map.model.version,
    reachedCount: reached.length,
    ...summarizeScorecardPrograms(reached, changed),
  };
}

/**
 * The scorecard's claim shape, as our validation lingua franca: every
 * external number — tracker fiscal notes today, scorecard shards, and
 * future sources — normalizes to this row, mirroring the deployed
 * scorecard's data contract (policy-keyed, provenance-carrying).
 */
export interface ValidationClaim {
  /** Source label, e.g. "Official fiscal note", "CRFB", "urban_sotsn" */
  source: string;
  sourceUrl?: string;
  /** The policy the claim scores — bill id for tracker claims */
  policy: string;
  metric: string;
  externalValue: number;
  peValue?: number;
  /** PE ÷ external, when both sides exist */
  ratio?: number;
  notes?: string;
  /** A short line under the source: its tier and period ("Official · FY2028"). */
  context?: string;
  /** The period the external estimate covers, when the review recorded it ("FY2028"). */
  window?: string;
  /**
   * The external estimate covers several years while PolicyEngine's covers
   * one, so the two are not compared: no ratio and no gap.
   */
  multiYear?: boolean;
}

const COMPARISON_TIERS: Record<string, string> = {
  official: 'Official',
  think_tank: 'Think tank',
  approximation: 'Approximation',
};

/**
 * "Official · FY2028"; a scorecard row is another bill, so it says so:
 * "Similar bill PolicyEngine scored".
 */
function comparisonContext(comparison: { tier?: string; kind?: string; window?: string }) {
  const parts =
    comparison.kind === 'scorecard'
      ? ['Similar bill PolicyEngine scored']
      : [comparison.tier ? (COMPARISON_TIERS[comparison.tier] ?? comparison.tier) : undefined];
  return [...parts, comparison.window].filter(Boolean).join(' · ') || undefined;
}

/** A fiscal note's label: who wrote it, as the tracker stored it, or the generic name. */
export function fiscalNoteLabel(validation: { fiscalNoteSource?: string }): string {
  return validation.fiscalNoteSource?.trim() || 'Official fiscal note';
}

/** Tracker validation_metadata → scorecard-shaped claims. */
export function claimsFromBillValidation(
  billId: string,
  validation: {
    fiscalNoteEstimate?: number;
    fiscalNoteSource?: string;
    fiscalNoteUrl?: string;
    peEstimate?: number;
    discrepancyExplanation?: string;
    externalAnalyses?: Array<{ source?: string; url?: string; estimate?: number; notes?: string }>;
    comparisons?: Array<{
      source: string;
      estimate: number;
      tier?: string;
      kind?: string;
      window?: string;
      peEstimate?: number;
      multiYear?: boolean;
      url?: string;
      note?: string;
    }>;
  }
): ValidationClaim[] {
  const pe = validation.peEstimate;
  // The review's comparison rows list every estimate, the fiscal note
  // among them, so they replace the older fields rather than add to them.
  if (validation.comparisons?.length) {
    return validation.comparisons.map((comparison) => {
      // A scorecard row compares a similar bill with that bill's own
      // estimate only: without one it has no gap, never the bill's.
      const peValue = comparison.kind === 'scorecard' ? comparison.peEstimate : pe;
      // A multi-year total is not compared with a one-year estimate.
      const multiYear = comparison.multiYear === true;
      return {
        source: comparison.source,
        sourceUrl: comparison.url,
        policy: billId,
        metric: 'budgetary_impact',
        externalValue: comparison.estimate,
        peValue,
        ratio:
          !multiYear && typeof peValue === 'number' && comparison.estimate !== 0
            ? peValue / comparison.estimate
            : undefined,
        notes: comparison.note,
        context: comparisonContext(comparison),
        ...(comparison.window ? { window: comparison.window } : {}),
        ...(multiYear ? { multiYear } : {}),
      };
    });
  }
  const claim = (
    source: string,
    externalValue: number,
    extra: Partial<ValidationClaim> = {}
  ): ValidationClaim => ({
    source,
    policy: billId,
    metric: 'budgetary_impact',
    externalValue,
    peValue: pe,
    ratio: typeof pe === 'number' && externalValue !== 0 ? pe / externalValue : undefined,
    ...extra,
  });
  return [
    ...(typeof validation.fiscalNoteEstimate === 'number'
      ? [
          // Named by its source: a proxy note (another bill's score) must not
          // read as this bill's own.
          claim(fiscalNoteLabel(validation), validation.fiscalNoteEstimate, {
            sourceUrl: validation.fiscalNoteUrl,
            notes: validation.discrepancyExplanation,
          }),
        ]
      : []),
    ...(validation.externalAnalyses ?? [])
      .filter((analysis) => analysis.source && typeof analysis.estimate === 'number')
      .map((analysis) =>
        claim(analysis.source!, analysis.estimate!, {
          sourceUrl: analysis.url,
          notes: analysis.notes,
        })
      ),
  ];
}
