// Title: 'OAKS' Sudoku (Odd Antidiagonal Knight Snake)
// Author: Stephen Jones
// Video: https://www.youtube.com/watch?v=k9D-RJYbmrs
// Source: https://cracking-the-cryptic.web.app/sudoku/rNLJPPB9d3

// Rules (from the video rules panel):
// - Normal 9x9 Sudoku rules apply.
// - Odd Antidiagonal: only three different digits appear on each marked main
//   diagonal, and all digits on both diagonals are odd.
// - Anti-Knight: identical digits cannot be a knight's move apart.
// - Box 5 Snake: digits 1-9 appear in a continuous orthogonal snake in the
//   central 3x3 box (Box 5).

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// 9 printed givens from the puzzle grid.
const givens = [
  ['R1C7', 6],
  ['R2C7', 4],
  ['R3C2', 9],
  ['R3C6', 1],
  ['R3C9', 2],
  ['R8C1', 7],
  ['R9C3', 4],
  ['R9C5', 3],
  ['R9C6', 6],
].map(([cell, value]) => new Given(cell, value));

// Two drawn corner-to-corner grey diagonals.
const mainDiag = graph.ray('R1C1', 1, 1);
const antiDiag = graph.ray('R1C9', 1, -1);
const diagCells = [...new Set([...mainDiag, ...antiDiag])];

const oddDiagonals = diagCells.map((cell) => new Given(cell, 1, 3, 5, 7, 9));

// Each diagonal consists of three 3-cell box segments (all-different within
// each box), so only three different digits appear on a diagonal iff its three
// 3-cell segments hold the same 3-digit set.
const antidiagonals = [
  new SameValues(3, ...mainDiag),
  new SameValues(3, ...antiDiag),
];

// Box 5 contains digits 1-9 once each, so 1-9 form a continuous orthogonal
// snake in Box 5 iff every cell in Box 5 is either 9 or orthogonally adjacent
// inside Box 5 to the cell holding cell + 1.
// Pair predicate: true when the second cell equals the first cell plus 1.
const isNextDigit = Pair.fnToKey((a, b) => b === a + 1, shape);
const box5 = graph.box(5);
const box5Set = new Set(box5);
const box5Snake = box5.map((cell) => new Or([
  new Given(cell, 9),
  ...graph.neighbours(cell)
    .filter((nb) => box5Set.has(nb))
    .map((nb) => new Pair(isNextDigit, 'snake', cell, nb)),
]));

return [
  shape,
  ...givens,
  new AntiKnight(),
  ...oddDiagonals,
  ...antidiagonals,
  ...box5Snake,
];
