import type { CSSProperties } from 'react';

/**
 * For each line of the cover's text outside its buttons (its title, its
 * details and its actions' messages): its box runs from the top of its
 * capitals to its baseline, without the line spacing above and below it or
 * the room the font keeps above capitals and below the baseline. The gaps
 * the cover sets between its lines are then the space between the letters.
 * Descenders, the parts of letters such as "g" below the baseline, hang into
 * the gap: a large title's reach about 8px, so in an 8px gap they can touch
 * capitals right under them. Browsers without `text-box` keep the whole line
 * box.
 */
export const TRIMMED_TO_LETTERS: CSSProperties = { textBox: 'trim-both cap alphabetic' };
