const REPORT_ID_ESCAPE = '~report-id~';
const LONE_SURROGATE = /[\uD800-\uDFFF]/u;

function needsReportIdEscape(id: string): boolean {
  return id === '' || id === '.' || id === '..' || LONE_SURROGATE.test(id);
}

/** Next.js passes an encoded dynamic parameter to the page. */
export function decodeReportRouteId(param: string, encoding?: string | string[]): string {
  const segment = decodeURIComponent(param);
  if (encoding === '1' && segment.startsWith(REPORT_ID_ESCAPE)) {
    try {
      const id: unknown = JSON.parse(segment.slice(REPORT_ID_ESCAPE.length));
      if (typeof id === 'string' && needsReportIdEscape(id)) {
        return id;
      }
    } catch {
      // A malformed escape still identifies the literal segment.
    }
  }
  return segment;
}

/**
 * Generates the absolute URL path to a report output page.
 *
 * @param countryId - The country ID (e.g., 'us', 'uk')
 * @param userReportId - The user report ID
 * @returns Absolute path to the report output page (e.g., '/us/report-output/123')
 */
export function getReportOutputPath(
  countryId: string,
  userReportId: string | number,
  { subpage, search = '' }: { subpage?: string; search?: string } = {}
): string {
  const id = String(userReportId);
  // JSON preserves lone surrogates, and the prefix keeps dot segments literal.
  const escaped = needsReportIdEscape(id);
  const segment = escaped
    ? `${REPORT_ID_ESCAPE}${encodeURIComponent(JSON.stringify(id))}`
    : encodeURIComponent(id);
  // The version distinguishes encoded IDs from existing IDs with the same segment.
  const query = escaped ? `${search}${search ? '&' : '?'}reportIdEncoding=1` : search;
  return `/${countryId}/report-output/${segment}${subpage ? `/${subpage}` : ''}${query}`;
}

/**
 * Generates the absolute URL path to a report configuration page.
 *
 * @param countryId - The country ID (e.g., 'us', 'uk')
 * @param userReportId - The user report ID
 * @returns Absolute path to the report configuration page
 */
export function getReportConfigPath(
  countryId: string,
  userReportId: string | number,
  search?: string
): string {
  return getReportOutputPath(countryId, userReportId, { subpage: 'config', search });
}
