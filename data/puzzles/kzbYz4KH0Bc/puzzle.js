// Title: Evergreen Sudoku Advent (22) - Mathrax
// Author: Richard
// Video: https://www.youtube.com/watch?v=kzbYz4KH0Bc
// Source: https://sudokupad.app/5sacijwt92

// Classic 9x9 sudoku with Mathrax intersection clues.
// Arithmetic circles (number + operator in +, -, x, /) apply to both pairs of
// diagonally opposite cells around the intersection; '-' is absolute difference
// and '/' is exact integer quotient of larger by smaller.
// 'E' marks an intersection where all four adjacent digits are even.
// No negative constraint is stated, and no 'O' circles appear in the grid.

const shape = new Shape('9x9');

// Drawn intersection circles, indexed by top-left adjacent cell (row, col).
const clues = [
  [1, 1, '24X'],
  [2, 8, '2/'],
  [3, 4, '9X'],
  [3, 6, '10+'],
  [4, 3, '9+'],
  [5, 5, 'E'],
  [6, 3, '4-'],
  [6, 7, '16X'],
  [7, 6, '16+'],
  [8, 2, '3-'],
  [8, 8, '3/'],
];

const pairKeys = {
  '-': (n) => Pair.fnToKey((a, b) => Math.abs(a - b) === n, shape),
  'X': (n) => Pair.fnToKey((a, b) => a * b === n, shape),
  '/': (n) => Pair.fnToKey((a, b) => a === n * b || b === n * a, shape),
};

const encodeClue = ([r, c, label]) => {
  const tl = makeCellId(r, c);
  const tr = makeCellId(r, c + 1);
  const bl = makeCellId(r + 1, c);
  const br = makeCellId(r + 1, c + 1);
  if (label === 'E') {
    return [tl, tr, bl, br].map((cell) => new Given(cell, 2, 4, 6, 8));
  }
  const op = label.slice(-1);
  const target = Number(label.slice(0, -1));
  const pairs = [[tl, br], [tr, bl]];
  if (op === '+') {
    return pairs.map(([a, b]) => new Sum(target, a, b));
  }
  // Custom Pair predicate matching the arithmetic operator on two diagonal cells.
  const key = pairKeys[op](target);
  return pairs.map(([a, b]) => new Pair(key, label, a, b));
};

return [
  shape,
  ...clues.flatMap(encodeClue),
];
