/**
 * The addresses of a published report's public page. This module imports
 * nothing, so the app's server, its pages and their tests can all use it.
 */

/** The website, which draws the research page and holds the authors' pictures. */
export const WEBSITE_ORIGIN = 'https://www.policyengine.org';

/**
 * The slugs that API v2 accepts: the words of a published report's address,
 * in lower case with single hyphens between them, at most 100 characters.
 */
export const PUBLISHED_REPORT_SLUG_PATTERN = /^(?=.{1,100}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The most characters that a slug may have. */
export const MAXIMUM_SLUG_LENGTH = 100;

/** Lower-case letters that Unicode doesn't write as a plain letter and an accent. */
const PLAIN_LETTERS: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ı: 'i',
};

/**
 * A slug made from a title's words: lower case, letters without their accents,
 * and one hyphen between words, with ligatures such as ﬁ written out. Letters
 * that have no accent to drop, such as ß or ø, are written in plain Latin
 * letters (PLAIN_LETTERS). Apostrophes are
 * dropped, and so are commas inside a number: "Raising the UK's personal
 * allowance to £15,000" gives `raising-the-uks-personal-allowance-to-15000`.
 * One over the limit is shortened at the last whole word that fits. Empty when
 * the title has no letter or digit.
 */
export function slugFromTitle(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[ßæœøłđðþı]/g, (letter) => PLAIN_LETTERS[letter])
    .replace(/['‘’ʼ]/g, '')
    .replace(/(\d),(?=\d)/g, '$1')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join('-');
  if (slug.length <= MAXIMUM_SLUG_LENGTH) {
    return slug;
  }
  const lastWordEnd = slug.lastIndexOf('-', MAXIMUM_SLUG_LENGTH);
  return slug.slice(0, lastWordEnd > 0 ? lastWordEnd : MAXIMUM_SLUG_LENGTH);
}

/**
 * The date that research posts' older addresses have in front of the name.
 * The website opens the post at such an address (its research post page, and
 * its rewrite of /research/ names to app v3), so no published report can
 * have it.
 */
const DATED_RESEARCH_ADDRESS = /^\d{4}-\d{2}-\d{2}-/;

/** Whether `slug` is one of `takenSlugs`, or one of them with a date in front. */
export function slugIsTaken(slug: string, takenSlugs: readonly string[]): boolean {
  return takenSlugs.includes(slug) || takenSlugs.includes(slug.replace(DATED_RESEARCH_ADDRESS, ''));
}

/**
 * A public page's path, for every link to one, so that the reader stays on
 * the host they opened it on. `runId` names an older version of the page.
 */
export function publishedReportPath(countryId: string, slug: string, runId?: string): string {
  const path = `/${countryId}/research/${slug}`;
  return runId ? `${path}?run=${encodeURIComponent(runId)}` : path;
}

/** A public page's full address on policyengine.org, for search engines and sharing cards. */
export function publishedReportUrl(countryId: string, slug: string): string {
  return `${WEBSITE_ORIGIN}${publishedReportPath(countryId, slug)}`;
}
