// Title: Tetris Sudoku
// Author: Ryan Oswald
// Video: https://www.youtube.com/watch?v=qqhwBX1VozQ
// Source: https://cracking-the-cryptic.web.app/sudoku/FL2ND6b6MF

// Rules encoded (from the video's spoken rules at 02:15):
// - Normal 9x9 sudoku rules apply.
// - All 7 shaded tetrominoes contain the exact same set of four digits.
//   (Four of the tetrominoes lie within single 3x3 boxes, so SameValues
//   across all 7 shapes enforces 4 distinct digits in every tetromino.)
// - Every unshaded cell sharing an orthogonal edge with a shaded cell
//   contains a digit strictly greater than that adjacent shaded cell's digit.

// 13 givens from the puzzle grid.
const givens = [
  ['R1C1', 7], ['R1C5', 8], ['R1C9', 9],
  ['R3C3', 6], ['R3C7', 7],
  ['R5C1', 2], ['R5C5', 4], ['R5C9', 5],
  ['R7C3', 2], ['R7C7', 3],
  ['R9C1', 8], ['R9C5', 6], ['R9C9', 7],
];

// 7 disjoint light-grey shaded tetrominoes (28 shaded underlay cells).
const tetrominoes = [
  ['R1C2', 'R1C3', 'R2C2', 'R3C2'],
  ['R3C4', 'R3C5', 'R3C6', 'R4C5'],
  ['R1C7', 'R1C8', 'R2C8', 'R2C9'],
  ['R4C1', 'R5C1', 'R6C1', 'R6C2'],
  ['R5C8', 'R5C9', 'R6C8', 'R6C9'],
  ['R7C3', 'R8C3', 'R9C3', 'R9C4'],
  ['R7C7', 'R8C7', 'R9C7', 'R9C6'],
];

const graph = cellGraph('9x9');
const shaded = new Set(tetrominoes.flat());

const borderInequalities = [...shaded].flatMap((cell) =>
  graph
    .neighbours(cell)
    .filter((nbr) => !shaded.has(nbr))
    .map((nbr) => new GreaterThan(nbr, cell))
);

return [
  new Shape('9x9'),
  ...givens.map(([cell, val]) => new Given(cell, val)),
  new SameValues(tetrominoes.length, ...tetrominoes.flat()),
  ...borderInequalities,
];
