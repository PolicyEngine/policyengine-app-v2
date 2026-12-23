import { countryIds } from '@/libs/countries';
import { Parameter } from '@/types/subIngredients/parameter';

/**
 * Where a reform came from. Provenance is what makes the flagship entry
 * modes (Ask/chat, Browse/tracker, Build/editor, one-off tools) composable:
 * every reform remembers its origin so reports can attribute it and other
 * modes can pick it up.
 */
export const reformSources = ['manual', 'chat', 'bill', 'tool'] as const;
export type ReformSource = (typeof reformSources)[number];

/**
 * How faithfully the encoded parameters represent the source material.
 * Only meaningful for non-manual sources (a bill may be approximated,
 * a chat encoding may cover a subset of what was asked).
 */
export const reformConfidences = ['exact', 'approximated', 'partial'] as const;
export type ReformConfidence = (typeof reformConfidences)[number];

export interface ReformProvenance {
  source: ReformSource;
  /** Source-specific reference: bill id, chat session id, tool slug */
  ref?: string;
  confidence?: ReformConfidence;
}

export const reformBaselines = ['current-law', 'current-policy'] as const;
export type ReformBaseline = (typeof reformBaselines)[number];

/**
 * The canonical reform object of the flagship app.
 *
 * A Reform is mutable content — unlike Policy, which is an immutable
 * record in the main PolicyEngine API. When a reform is simulated, it is
 * materialized into a canonical Policy via the existing createPolicy()
 * flow and the resulting id is linked back via policyId. It carries no
 * user identifier: its owner comes from the session (see
 * hooks/useFlagshipStores).
 */
export interface Reform {
  id?: string;
  countryId: (typeof countryIds)[number];
  label?: string | null;
  /**
   * The v1 policy the reform is saved as: its numeric ID in the Public
   * API's v1 routes (`/{country}/policy/{id}`), as text. Null for a reform
   * saved only as a v2 policy.
   */
  policyId?: string | null;
  /**
   * The v2 policy the reform is saved as: its `/v2/policies` UUID, on the
   * v2 routes. Null or absent for a reform saved only as a v1 policy.
   */
  v2PolicyId?: string | null;
  parameters: Parameter[];
  /**
   * Set when the reform's changes could not be loaded (a saved reform
   * whose v1 policy did not load). `parameters` is then empty and must
   * not be shown, run, matched or saved as the reform's changes.
   */
  parametersUnavailable?: boolean;
  /**
   * The parameters the reform's policy (API v1 or API v2) sets that the
   * current model no longer has, as the API reports them. Set only when
   * there are some: the reform must not be run.
   */
  missingParameters?: string[];
  baseline: ReformBaseline;
  provenance: ReformProvenance;
  /**
   * Set when its owner archived it: it leaves the library's grid, with its
   * reports, for the "Archived" section, and Build doesn't pick it by
   * itself. Absent means not archived.
   */
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const CURRENT_LAW_BASELINE: ReformBaseline = 'current-law';
