// Title: Hidden Clone Sudoku
// Author: Sam Cappleman-Lynes
// Video: https://www.youtube.com/watch?v=8s7LPmQyWHA
// Source: https://cracking-the-cryptic.web.app/sudoku/3Btgb7QLLp

// Rules (from the video's on-screen rules panel):
// - Normal 9x9 sudoku rules apply.
// - The 8-cell shaded region must be cloned at least once somewhere else in
//   the grid without rotation or reflection, with equal digits in
//   corresponding cells.
// - The clone may overlap partially with the shaded region, but not
//   completely (non-zero translation).
// - Digits may repeat in the shaded region.

const shape = new Shape('9x9');

// 14 givens from the puzzle grid.
const givens = [
  ['R1C6', 1], ['R1C7', 2],
  ['R2C7', 3], ['R2C8', 4],
  ['R3C8', 5], ['R3C9', 6],
  ['R4C9', 7],
  ['R6C1', 1],
  ['R7C1', 7], ['R7C2', 2],
  ['R8C2', 4], ['R8C3', 8],
  ['R9C3', 6], ['R9C4', 3],
].map(([cell, digit]) => new Given(cell, digit));

// 8 light-grey (#CFCFCF) shaded cells.
const shadedCells = [
  'R3C4', 'R4C5', 'R5C6', 'R6C7',
  'R7C6', 'R6C5', 'R5C4', 'R4C3',
];
const shadedCoords = shadedCells.map(parseCellId);

const minRow = Math.min(...shadedCoords.map(c => c.row));
const maxRow = Math.max(...shadedCoords.map(c => c.row));
const minCol = Math.min(...shadedCoords.map(c => c.col));
const maxCol = Math.max(...shadedCoords.map(c => c.col));

const rowShifts = Array.from(
  { length: (9 - maxRow) - (1 - minRow) + 1 },
  (_, i) => (1 - minRow) + i,
);
const colShifts = Array.from(
  { length: (9 - maxCol) - (1 - minCol) + 1 },
  (_, i) => (1 - minCol) + i,
);

// Disjoin over all 24 in-bounds non-zero translations (dr, dc) != (0, 0).
// Using Or without an auxiliary selector Var enforces "at least once" without
// multiplying solutions if a grid has more than one valid clone placement.
const hiddenClone = new Or(
  rowShifts.flatMap(dr =>
    colShifts
      .filter(dc => dr !== 0 || dc !== 0)
      .map(dc =>
        new And(
          shadedCoords.map(({ row, col }) =>
            new SameValues(
              2,
              makeCellId(row, col),
              makeCellId(row + dr, col + dc),
            )
          ),
        )
      )
  ),
);

return [
  shape,
  ...givens,
  hiddenClone,
];
