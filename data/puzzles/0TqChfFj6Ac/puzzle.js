// Title: Plus Or Minus A Square
// Author: Aad van de Wetering
// Video: https://www.youtube.com/watch?v=0TqChfFj6Ac
// Source: https://sudokupad.app/ygypnt7262

// Rules:
// - Normal 9x9 Sudoku rules apply.
// - In every horizontal domino, the sum or difference of the two digits is a
//   square number.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// 8 given digits printed in the puzzle grid.
const givens = [
  ['R1C7', 7],
  ['R3C3', 5],
  ['R4C4', 5],
  ['R4C6', 7],
  ['R6C4', 2],
  ['R6C6', 4],
  ['R7C7', 8],
  ['R9C3', 9],
].map(([cell, digit]) => new Given(cell, digit));

// Predicate: a + b or |a - b| is a perfect square. Over digits 1..9 (distinct
// within a row), sums lie in 3..17 and positive differences lie in 1..8, so the
// reachable squares are 1, 4, 9, and 16.
const squares = new Set([1, 4, 9, 16]);
const squareSumOrDiff = Pair.fnToKey(
  (a, b) => squares.has(a + b) || squares.has(Math.abs(a - b)),
  shape,
);

// Apply the relation to every horizontal domino (all cells with a right neighbour).
const horizontalDominoes = graph.makeReplicate(
  new Pair(squareSumOrDiff, 'SquareSumOrDiff', 'R1C1', 'R1C2'),
  graph.cells().filter(cell => graph.step(cell, 0, 1)),
);

return [
  shape,
  ...givens,
  horizontalDominoes,
];
