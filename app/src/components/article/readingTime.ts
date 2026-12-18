const WORDS_A_MINUTE = 200;

/** "N min read", for a text of this many words. */
export function readingTimeForWords(wordCount: number): string {
  return `${Math.max(1, Math.ceil(wordCount / WORDS_A_MINUTE))} min read`;
}
