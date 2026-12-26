import { describe, expect, test } from 'vitest';
import {
  MAXIMUM_SLUG_LENGTH,
  PUBLISHED_REPORT_SLUG_PATTERN,
  slugFromTitle,
} from '@/libs/flagship/publishedReportAddress';

describe('slugFromTitle', () => {
  test('given an apostrophe, a currency and a number with a comma then only its words and digits stay', () => {
    expect(slugFromTitle("Raising the UK's personal allowance to £15,000")).toBe(
      'raising-the-uks-personal-allowance-to-15000'
    );
  });

  test('given a typographic apostrophe then it is dropped too', () => {
    expect(slugFromTitle('Utah’s child tax credit')).toBe('utahs-child-tax-credit');
  });

  test('given a comma between words then a hyphen takes its place', () => {
    expect(slugFromTitle('Poverty, 2026 and after')).toBe('poverty-2026-and-after');
  });

  test('given letters with accents then they are written without them', () => {
    expect(slugFromTitle('Réforme à la Española')).toBe('reforme-a-la-espanola');
  });

  test('given letters that have no accent to drop then each is written in plain Latin letters', () => {
    expect(slugFromTitle('Straße, Łódź, Ørsted, Æsir, Œuvre, Þing, Đorđe')).toBe(
      'strasse-lodz-orsted-aesir-oeuvre-thing-dorde'
    );
  });

  test('given a ligature then its letters are written out', () => {
    expect(slugFromTitle('The ﬁnancial eﬀect')).toBe('the-financial-effect');
  });

  test('given signs around and between words then there is one hyphen between words and none at the ends', () => {
    expect(slugFromTitle('  --The “Family” Act / 2026?! ')).toBe('the-family-act-2026');
  });

  test('given more than 100 characters then it ends at the last whole word that fits', () => {
    const tenLetterWords = Array.from({ length: 12 }, () => 'abcdefghij').join(' ');

    const slug = slugFromTitle(tenLetterWords);

    // Nine words and their hyphens take 98 characters; a tenth would take 109.
    expect(slug).toBe(Array.from({ length: 9 }, () => 'abcdefghij').join('-'));
    expect(slug).toMatch(PUBLISHED_REPORT_SLUG_PATTERN);
  });

  test('given words that fill exactly 100 characters then the last word stays', () => {
    const words = `${'a'.repeat(49)} ${'b'.repeat(50)}`;

    expect(slugFromTitle(`${words} more`)).toBe(words.replace(' ', '-'));
  });

  test('given one word over 100 characters then its first 100 stay', () => {
    expect(slugFromTitle('a'.repeat(150))).toBe('a'.repeat(MAXIMUM_SLUG_LENGTH));
  });

  test('given no letter or digit then it is empty', () => {
    expect(slugFromTitle('¿…?')).toBe('');
  });
});
