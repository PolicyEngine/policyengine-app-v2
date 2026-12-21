/** The most characters that a slug may have. */
export const MAXIMUM_SLUG_LENGTH = 100;

/**
 * A slug made from a title's words: lower case, letters without their accents,
 * and one hyphen between words. Apostrophes are dropped, and so are commas
 * inside a number: "Raising the UK's personal allowance to £15,000" gives
 * `raising-the-uks-personal-allowance-to-15000`. One over the limit is shortened
 * at the last whole word that fits. Empty when the title has no letter or digit.
 */
export function slugFromTitle(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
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
