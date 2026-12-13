// Title: Royal Clone
// Author: Philipp Huber
// Video: https://www.youtube.com/watch?v=wLo-r4V75d4
// Source: https://cracking-the-cryptic.web.app/sudoku/HgNJLgBgmG

// Rules (from video rules panel):
// - Normal 9x9 Sudoku rules apply.
// - Anti-king: identical digits cannot be diagonally adjacent.
// - Killer cages: digits in each cage sum to the given total.
// - Exact clones: the three grey 3x3 boxes (Boxes 1, 5, and 9) are exact
//   clones of each other, holding identical digits in matching positions.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Givens from the puzzle grid.
const givens = [
  new Given('R2C5', 4),
  new Given('R6C1', 8),
];

// Killer cages from the puzzle grid (all 5 lie within the grey boxes).
const cages = [
  new Cage(17, 'R2C2', 'R2C3', 'R3C1', 'R3C2', 'R3C3'),
  new Cage(17, 'R4C5', 'R5C5', 'R6C5'),
  new Cage(6, 'R4C6', 'R5C6'),
  new Cage(13, 'R5C4', 'R6C4'),
  new Cage(35, 'R7C7', 'R7C8', 'R7C9', 'R8C7', 'R8C8'),
];

// Grey underlays shade Boxes 1, 5, and 9; replicate one 3-way cell equality
// across all 9 relative positions of Box 1.
const clones = graph.makeReplicate(
  new SameValues(3, 'R1C1', 'R4C4', 'R7C7'),
  graph.box(1),
);

return [
  shape,
  new AntiKing(),
  ...givens,
  ...cages,
  clones,
];
