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
