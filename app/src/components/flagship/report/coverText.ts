import type { CSSProperties } from 'react';

/**
 * For each line of text in a report's cover, its details and its actions'
 * messages included: its box runs from the top of its capitals to its
 * baseline, without the line spacing above and below it or the room the font
 * keeps above capitals and below the baseline. The gaps the cover sets
 * between its lines are then the space between the letters. Letters that
 * reach below the baseline, such as "g", hang into the gap: a large title's
 * reach about 8px, so in an 8px gap they can touch capitals right under them.
 * Browsers without `text-box` keep the whole line box.
 */
export const TRIMMED_TO_LETTERS: CSSProperties = { textBox: 'trim-both cap alphabetic' };
