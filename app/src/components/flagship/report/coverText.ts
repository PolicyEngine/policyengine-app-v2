import type { CSSProperties } from 'react';

/**
 * For each line of text in a report's cover: its box runs from the top of
 * its capitals to its baseline, without the line spacing above and below it
 * or the room the font keeps above capitals and below the baseline. The gaps
 * the cover sets between its lines are then the space between the letters.
 * Letters that reach below the baseline, such as "g", hang into the gap.
 * Browsers without `text-box` keep the whole line box.
 */
export const TRIMMED_TO_LETTERS: CSSProperties = { textBox: 'trim-both cap alphabetic' };
