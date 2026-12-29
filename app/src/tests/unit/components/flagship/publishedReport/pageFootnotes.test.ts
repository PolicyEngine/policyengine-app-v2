import { describe, expect, test } from 'vitest';
import { pageFootnoteNumbers } from '@/components/flagship/publishedReport/pageFootnotes';

describe('pageFootnoteNumbers', () => {
  test('given a footnote 1 in each of two texts then they are footnotes 1 and 2 of the page', () => {
    expect(
      pageFootnoteNumbers([
        'The first claim.[^1]\n\n[^1]: The first source.',
        'The second claim.[^1]\n\n[^1]: The second source.',
      ])
    ).toEqual([{ '1': 1 }, { '1': 2 }]);
  });

  test('given named footnotes then they are numbered in the order they are first called', () => {
    expect(
      pageFootnoteNumbers([
        'Costs[^cost] and gains[^gain], and costs again[^cost].\n\n[^gain]: The gains.\n\n[^cost]: The costs.',
      ])
    ).toEqual([{ cost: 1, gain: 2 }]);
  });

  test('given a note that calls another then the other comes after every call in the text, as the Markdown reader lists them', () => {
    expect(
      pageFootnoteNumbers(['A[^a] and C[^c].\n\n[^a]: See B.[^b]\n\n[^b]: B.\n\n[^c]: C.'])
    ).toEqual([{ a: 1, c: 2, b: 3 }]);
  });

  test('given a note that nothing calls, and one that only it calls, then neither has a number', () => {
    expect(
      pageFootnoteNumbers([
        'No calls.\n\n[^x]: See A.[^a]\n\n[^a]: A.',
        'A claim.[^1]\n\n[^1]: One.',
      ])
    ).toEqual([{}, { '1': 1 }]);
  });

  test("given a call in a table cell past the heading's columns, which the reader leaves out, then it has no number", () => {
    expect(
      pageFootnoteNumbers([
        '| H |\n|---|\n| x | extra[^a] |\n\nB[^b]\n\n[^a]: Note A.\n\n[^b]: Note B.',
      ])
    ).toEqual([{ b: 1 }]);
  });

  test('given a note defined inside a note that nothing calls then it is numbered where its call is', () => {
    expect(
      pageFootnoteNumbers(['A[^a] then B[^b]\n\n[^x]: X\n\n    [^a]: A nested in x\n\n[^b]: B top'])
    ).toEqual([{ a: 1, b: 2 }]);
  });

  test('given texts without footnotes then they have no numbers', () => {
    expect(pageFootnoteNumbers(['No notes here.', ''])).toEqual([{}, {}]);
  });
});
