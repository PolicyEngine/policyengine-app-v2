import type { MetadataRegionEntry } from '@/types/metadata';

/** The kinds of UK region v1 named by their name and the catalog names by ONS code. */
const NAMED_REGION_PREFIXES = ['constituency/', 'local_authority/'] as const;

/**
 * The catalog code a report on the v2 routes is sent with, for the region
 * the reader chose. On the v2 routes the region picker lists the model
 * catalog's regions (`economy_options.region`, each named by its code), so
 * a choice made there is already a code: `us`, `state/ca`,
 * `constituency/E14001063`. The whole country is the catalog's national
 * region.
 *
 * A UK constituency or local authority chosen on the v1 routes is named
 * by its name (`constituency/Sheffield Central`), as a draft or report
 * made while app v3 ran on API v1 still holds it; it is sent by the ONS
 * code of the catalog region of the same kind with that name. Anything the
 * catalog does not list is sent as it is, and API v2 refuses it, saying
 * which region.
 */
export function catalogRegionCode(
  region: string | undefined,
  countryId: string,
  regions: readonly Pick<MetadataRegionEntry, 'name' | 'label' | 'type'>[]
): string {
  if (!region || region === countryId) {
    return regions.find((entry) => entry.type === 'national')?.name ?? countryId;
  }
  if (regions.some((entry) => entry.name === region)) {
    return region;
  }
  const prefix = NAMED_REGION_PREFIXES.find((candidate) => region.startsWith(candidate));
  if (prefix) {
    const name = region.slice(prefix.length).trim().toLowerCase();
    const named = regions.find(
      (entry) => entry.name.startsWith(prefix) && entry.label.trim().toLowerCase() === name
    );
    if (named) {
      return named.name;
    }
  }
  return region;
}
