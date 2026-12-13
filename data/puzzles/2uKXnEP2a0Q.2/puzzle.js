// Title: CTC Slot Killer
// Author: Swaroop Guggilam
// Video: https://www.youtube.com/watch?v=2uKXnEP2a0Q
// Source: https://cracking-the-cryptic.web.app/sudoku/Lr8MHdgq9J

// Normal sudoku rules apply (default 9x9 rows, columns, and 3x3 boxes).
// Killer cages: digits in each dashed cage are distinct and sum to its total.
// Slot machine: the three grey-shaded columns (columns 1, 5, and 9) contain
// the same 9-digit sequence read top to bottom, wrapping cyclically from row 9
// back to row 1, starting at a different row in each column. (Rules text is
// absent from the source link and established by the Cracking the Cryptic
// video featuring this puzzle, https://www.youtube.com/watch?v=YS_-neLf_jE.)

const graph = cellGraph('9x9');
const col1 = graph.column(1);
const col5 = graph.column(5);
const col9 = graph.column(9);

// Cyclic slot-machine match between two columns: colA[r] == colB[(r + k) mod 9]
// for every row r and some non-zero cyclic shift k in 1..8 (k = 0 is excluded
// by both "different starting point" and normal sudoku row uniqueness).
// SameValues(2, a, b) constrains two single cells to hold the same digit.
// Relating col1 to col5 and col1 to col9 is sufficient by transitivity of
// cyclic shifts.
const cyclicMatch = (colA, colB) => new Or(
  Array.from({ length: 8 }, (_, i) => {
    const k = i + 1;
    return new And(
      colA.map((cell, r) => new SameValues(2, cell, colB[(r + k) % 9]))
    );
  })
);

// Givens, transcribed from the source grid.
const givens = [
  new Given('R1C6', 3),
  new Given('R3C4', 2),
  new Given('R3C6', 9),
  new Given('R4C7', 7),
  new Given('R5C2', 4),
  new Given('R5C8', 8),
  new Given('R6C3', 5),
  new Given('R7C4', 6),
  new Given('R7C6', 1),
  new Given('R9C4', 3),
];

// Killer cages, transcribed from the source's nine dashed cages.
const cages = [
  new Cage(42, 'R1C1', 'R1C2', 'R1C3', 'R2C1', 'R3C1', 'R3C2', 'R3C3'),
  new Cage(29, 'R7C1', 'R7C2', 'R7C3', 'R8C1', 'R9C1', 'R9C2', 'R9C3'),
  new Cage(35, 'R1C7', 'R1C8', 'R1C9', 'R2C7', 'R3C7', 'R3C8', 'R3C9'),
  new Cage(34, 'R7C7', 'R7C8', 'R7C9', 'R8C7', 'R9C7', 'R9C8', 'R9C9'),
  new Cage(23, 'R4C8', 'R4C9', 'R5C9', 'R6C8', 'R6C9'),
  new Cage(25, 'R4C1', 'R4C2', 'R5C1', 'R6C1', 'R6C2'),
  new Cage(21, 'R2C4', 'R2C5', 'R2C6', 'R3C5'),
  new Cage(19, 'R7C5', 'R8C4', 'R8C5', 'R8C6'),
  new Cage(25, 'R4C4', 'R4C5', 'R4C6', 'R5C5', 'R6C5'),
];

const slotMachine = [
  cyclicMatch(col1, col5),
  cyclicMatch(col1, col9),
];

return [
  new Shape('9x9'),
  ...givens,
  ...cages,
  ...slotMachine,
];
