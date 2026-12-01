/**
 * Utilities for encoding/decoding shareable report URLs
 *
 * Encodes user associations (not base ingredients) into a URL using ReportIngredientsInput.
 * When decoding, we use the user associations to fetch base ingredients
 * via the shared useFetchReportIngredients utility.
 *
 * This approach mirrors the existing useUserReportById architecture:
 * user associations → fetch base ingredients → return EnhancedUserReport
 *
 * Uses URL-safe base64 encoding for maximum browser compatibility.
 */

import { ReportIngredientsInput } from '@/hooks/utils/useFetchReportIngredients';
import { countryIds, isCountryId } from '@/libs/countries';
import type { SavedGeographySelection } from '@/models/geography';
import { canonicalRegionCode } from '@/models/region';
import { UserPolicy } from '@/types/ingredients/UserPolicy';
import { UserHouseholdPopulation } from '@/types/ingredients/UserPopulation';
import { UserReport } from '@/types/ingredients/UserReport';
import { UserSimulation } from '@/types/ingredients/UserSimulation';
import { getReportOutputPath } from './reportRouting';

type ShareDataPayload = Omit<ReportIngredientsInput, 'userReport' | 'userGeographies'> & {
  userReport: Omit<ReportIngredientsInput['userReport'], 'id' | 'reportId'> & {
    id?: string | number | null;
    reportId: string | number;
  };
  userGeographies: (Omit<SavedGeographySelection, 'geographyId'> & {
    geographyId: string | number;
  })[];
};

const BASE64_WHITESPACE = /[\t\n\f\r ]/g;

function toUrlSafeBase64(base64: string): string {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Encode ReportIngredientsInput to a URL-safe base64 string.
 * Uses URL-safe characters: + → -, / → _, removes = padding.
 */
export function encodeShareData(data: unknown): string {
  // Escape non-Latin1 characters so btoa accepts Unicode labels. JSON.parse
  // restores them, preserving compatibility with existing shared links.
  const json = (JSON.stringify(data) ?? 'null').replace(
    /[\u0100-\uffff]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
  return toUrlSafeBase64(btoa(json));
}

/**
 * Decode URL-safe base64 string back to ReportIngredientsInput.
 * Returns null if decoding fails or data is invalid.
 */
export function decodeShareData(encoded: string): ReportIngredientsInput | null {
  try {
    // Restore standard base64 characters and ignore whitespace before padding.
    let base64 = encoded.replace(BASE64_WHITESPACE, '').replace(/-/g, '+').replace(/_/g, '/');

    // Add back padding if needed
    const paddingNeeded = (4 - (base64.length % 4)) % 4;
    base64 += '='.repeat(paddingNeeded);

    let json: string;
    try {
      json = atob(base64);
    } catch (atobError) {
      console.error('[decodeShareData] atob() failed:', atobError);
      return null;
    }

    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch (parseError) {
      console.error('[decodeShareData] JSON.parse() failed:', parseError);
      return null;
    }

    if (!isValidShareData(data)) {
      console.error('[decodeShareData] Validation failed');
      return null;
    }

    const { id, reportId, ...userReport } = data.userReport;
    return {
      ...data,
      userReport: {
        ...userReport,
        reportId: String(reportId),
        ...(id == null ? {} : { id: String(id) }),
      },
      userGeographies: data.userGeographies.map((geography) => ({
        ...geography,
        geographyId: canonicalRegionCode(String(geography.geographyId)),
      })),
    };
  } catch (error) {
    console.error('[decodeShareData] Unexpected error:', error);
    return null;
  }
}

/**
 * Older links can include numeric record IDs.
 */
function isShareId(value: unknown): value is string | number {
  return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));
}

function isShareLabel(value: unknown): boolean {
  return value == null || typeof value === 'string';
}

function isValidAssociationArray(
  arr: unknown,
  idField: string,
  additionalValidator?: (item: Record<string, unknown>) => boolean
): boolean {
  if (!Array.isArray(arr)) {
    return false;
  }
  return arr.every((item) => {
    if (!item || typeof item !== 'object') {
      return false;
    }
    const obj = item as Record<string, unknown>;
    return (
      isShareId(obj[idField]) &&
      isCountryId(obj.countryId) &&
      isShareLabel(obj.label) &&
      (additionalValidator?.(obj) ?? true)
    );
  });
}

/**
 * Validate the share payload before normalizing legacy IDs.
 */
export function isValidShareData(data: unknown): data is ShareDataPayload {
  if (!data || typeof data !== 'object') {
    console.error('[isValidShareData] Data is not an object:', typeof data);
    return false;
  }

  const obj = data as Record<string, unknown>;

  // Validate userReport
  if (!obj.userReport || typeof obj.userReport !== 'object') {
    console.error('[isValidShareData] userReport missing or not an object');
    return false;
  }
  const userReport = obj.userReport as Record<string, unknown>;
  if (!isShareLabel(userReport.label)) {
    console.error('[isValidShareData] userReport.label is invalid');
    return false;
  }
  if (!isShareId(userReport.reportId)) {
    console.error(
      '[isValidShareData] userReport.reportId is not a string or number:',
      userReport.reportId
    );
    return false;
  }
  if (userReport.id != null && !isShareId(userReport.id)) {
    console.error('[isValidShareData] userReport.id is invalid:', userReport.id);
    return false;
  }
  if (typeof userReport.countryId !== 'string') {
    console.error('[isValidShareData] userReport.countryId is not a string:', userReport.countryId);
    return false;
  }
  if (!isCountryId(userReport.countryId)) {
    console.error(
      '[isValidShareData] userReport.countryId not in allowed list:',
      userReport.countryId,
      'allowed:',
      countryIds
    );
    return false;
  }

  // Validate arrays with their required fields (IDs can be strings or numbers)
  if (!isValidAssociationArray(obj.userSimulations, 'simulationId')) {
    console.error('[isValidShareData] userSimulations validation failed:', obj.userSimulations);
    return false;
  }

  if (!isValidAssociationArray(obj.userPolicies, 'policyId')) {
    console.error('[isValidShareData] userPolicies validation failed:', obj.userPolicies);
    return false;
  }

  if (!isValidAssociationArray(obj.userHouseholds, 'householdId')) {
    console.error('[isValidShareData] userHouseholds validation failed:', obj.userHouseholds);
    return false;
  }

  if (
    !isValidAssociationArray(obj.userGeographies, 'geographyId', (geo) =>
      ['national', 'subnational'].includes(geo.scope as string)
    )
  ) {
    console.error('[isValidShareData] userGeographies validation failed:', obj.userGeographies);
    return false;
  }

  return true;
}

/**
 * Build shareable URL path with encoded share data
 * Returns path + query string using userReportId in path
 * (e.g., "/us/report-output/sur-abc123?share=...")
 * Caller should prepend origin if full URL is needed
 */
export function buildSharePath(data: ReportIngredientsInput): string {
  return getReportOutputPath(data.userReport.countryId, getShareDataUserReportId(data), {
    search: `?share=${encodeShareData(data)}`,
  });
}

/**
 * Extract ReportIngredientsInput from URL search params
 * Returns null if share param is missing or invalid
 */
export function extractShareDataFromUrl(
  query: string | URLSearchParams
): ReportIngredientsInput | null {
  return readShareQuery(query)?.data ?? null;
}

/** Read the share data and preserve the meaning of its token on subsequent navigation. */
export function readShareQuery(
  query: string | URLSearchParams
): { data: ReportIngredientsInput; search: string } | null {
  const original = new URLSearchParams(query).get('share');
  if (!original) {
    return null;
  }

  // An unescaped "+" in legacy Base64 is meaningful. A raw query lets us
  // preserve explicitly encoded whitespace while recovering those plus signs.
  const recovered =
    typeof query === 'string'
      ? (new URLSearchParams(query.replace(/\+/g, '%2B')).get('share') ?? original)
      : original.replace(/ /g, '+');
  for (const token of recovered === original ? [original] : [recovered, original]) {
    const data = decodeShareData(token);
    if (data) {
      // Subsequent navigation can normalize query spelling again.
      return { data, search: `?share=${toUrlSafeBase64(token.replace(BASE64_WHITESPACE, ''))}` };
    }
  }
  return null;
}

/**
 * Create ReportIngredientsInput from user associations for sharing
 *
 * Takes the user association objects and strips userId/timestamps for sharing.
 * Base ingredient data is not included since it will be fetched from the API
 * when the shared link is opened.
 */
export function createShareData(
  userReport: UserReport,
  userSimulations: UserSimulation[],
  userPolicies: UserPolicy[],
  userHouseholds: UserHouseholdPopulation[],
  userGeographies: SavedGeographySelection[]
): ReportIngredientsInput | null {
  // userReport must have an id and reportId
  if (!userReport.id || !userReport.reportId) {
    return null;
  }

  // Helper to strip userId and timestamp fields
  const stripUserFields = <T extends { userId?: string; createdAt?: string; updatedAt?: string }>(
    obj: T
  ): Omit<T, 'userId' | 'createdAt' | 'updatedAt'> => {
    const { userId, createdAt, updatedAt, ...rest } = obj;
    return rest;
  };

  return {
    userReport: stripUserFields(userReport),
    userSimulations: userSimulations.map(stripUserFields),
    userPolicies: userPolicies.map(stripUserFields),
    userHouseholds: userHouseholds.map(stripUserFields),
    userGeographies: userGeographies.map((geography) => ({ ...geography })),
  };
}

/**
 * Get the userReportId from ReportIngredientsInput
 * Used for URL path and idempotent save
 */
export function getShareDataUserReportId(shareData: ReportIngredientsInput): string {
  const { id, reportId } = shareData.userReport;
  return String(isShareId(id) ? id : reportId);
}
