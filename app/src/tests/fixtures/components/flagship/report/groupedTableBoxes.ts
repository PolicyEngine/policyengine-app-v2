import { within } from '@test-utils';

/** Whether a cell draws its side of its group's box: a 1px solid line on that side. */
const drawsSide = (cell: HTMLElement, side: 'Top' | 'Bottom' | 'Left' | 'Right') =>
  (cell.style[`border${side}` as 'borderTop'] ?? '').includes('1px solid');

/** A group's rows that show: its heading row, then its rows of values. */
export const shownRows = (group: HTMLElement) => within(group).getAllByRole('row');

/** A row's cells, its name first. */
export const cellsOf = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>('th, td')];

/**
 * Which sides and corners of a grouped table's group are drawn as one box:
 * a line along the top of its first row, the bottom of its last, the left of
 * every first cell and the right of every last cell, with each corner rounded.
 */
export function groupBox(group: HTMLElement) {
  const rows = shownRows(group).map(cellsOf);
  const firstRow = rows[0];
  const lastRow = rows[rows.length - 1];
  return {
    top: firstRow.every((cell) => drawsSide(cell, 'Top')),
    bottom: lastRow.every((cell) => drawsSide(cell, 'Bottom')),
    left: rows.every((cells) => drawsSide(cells[0], 'Left')),
    right: rows.every((cells) => drawsSide(cells[cells.length - 1], 'Right')),
    corners: [
      firstRow[0].style.borderTopLeftRadius,
      firstRow[firstRow.length - 1].style.borderTopRightRadius,
      lastRow[0].style.borderBottomLeftRadius,
      lastRow[lastRow.length - 1].style.borderBottomRightRadius,
    ],
  };
}

/** The lines drawn between a group's rows: each row's top, after its first. */
export const linesBetweenRows = (group: HTMLElement) =>
  shownRows(group)
    .slice(1)
    .map(
      (row) =>
        row.style.borderTop !== '' ||
        cellsOf(row).some((cell) => (cell.style.borderTop ?? '') !== '')
    );

/** Every cell of a group's box, its heading row's included: the cells that fill the box. */
export const boxCells = (group: HTMLElement) => shownRows(group).flatMap(cellsOf);
