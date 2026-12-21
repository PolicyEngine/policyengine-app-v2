import { describe, expect, test } from 'vitest';
import { pageFootnotes } from '@/components/flagship/publishedReport/pageFootnotes';

describe('pageFootnotes', () => {
  test('given a footnote 1 in each of two texts then they become footnotes 1 and 2, and the page holds both notes', () => {
    const footnotes = pageFootnotes([
      'The first claim.[^1]\n\n[^1]: The first source.',
      'The second claim.[^1]\n\n[^1]: The second source.',
    ]);

    expect(footnotes.texts).toEqual([
      'The first claim.[^1]\n\n[^1]: The first source.',
      'The second claim.[^2]\n\n[^2]: The second source.',
    ]);
    expect(footnotes.footnotesMarkdown).toBe(
      '[^1] [^2]\n\n[^1]: The first source.\n\n[^2]: The second source.'
    );
  });

  test('given named footnotes then they are numbered in the order they are first called', () => {
    const footnotes = pageFootnotes([
      'Costs[^cost] and gains[^gain], and costs again[^cost].\n\n[^gain]: The gains.\n\n[^cost]: The costs.',
    ]);

    expect(footnotes.texts).toEqual([
      'Costs[^1] and gains[^2], and costs again[^1].\n\n[^2]: The gains.\n\n[^1]: The costs.',
    ]);
    expect(footnotes.footnotesMarkdown).toBe('[^1] [^2]\n\n[^1]: The costs.\n\n[^2]: The gains.');
  });

  test('given a footnote call in code then it is left as typed', () => {
    const footnotes = pageFootnotes([
      'A claim.[^1]\n\n[^1]: A source.',
      'Type `[^1]` for a note.[^1]\n\n[^1]: How notes work.',
    ]);

    expect(footnotes.texts[1]).toBe('Type `[^1]` for a note.[^2]\n\n[^2]: How notes work.');
  });

  test('given a note of two paragraphs then the page holds all of it', () => {
    const footnotes = pageFootnotes([
      'A claim.[^1]\n\n[^1]: The first part.\n\n    The second part.',
    ]);

    expect(footnotes.footnotesMarkdown).toBe(
      '[^1]\n\n[^1]: The first part.\n\n    The second part.'
    );
  });

  test('given no footnotes, or a note that nothing calls, then the texts stay as they are and the page has no notes', () => {
    const texts = ['No notes here.', 'A note nothing calls.\n\n[^1]: Unused.'];

    const footnotes = pageFootnotes(texts);

    expect(footnotes.texts).toEqual(texts);
    expect(footnotes.footnotesMarkdown).toBe('');
  });
});
