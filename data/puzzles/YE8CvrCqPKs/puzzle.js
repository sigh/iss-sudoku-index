// Title: T Sudoku
// Author: Aad Van De Wetering
// Video: https://www.youtube.com/watch?v=YE8CvrCqPKs
// Source: https://cracking-the-cryptic.web.app/sudoku/m3mg9FJm8B

// Rules:
// - Normal 9x9 sudoku rules apply.
// - The two grey T shapes contain the same five different digits.
// - A digit in a grey cell is always strictly smaller than the digit in any
//   orthogonally adjacent white cell.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Drawn givens on the 9x9 grid.
const givens = [
  ['R1C6', 5], ['R1C8', 9], ['R1C9', 3],
  ['R2C2', 8], ['R2C8', 6],
  ['R3C6', 1], ['R3C9', 5],
  ['R5C7', 6], ['R5C9', 1],
  ['R6C5', 2], ['R6C9', 9],
  ['R8C1', 4], ['R8C2', 3], ['R8C9', 2],
].map(([cell, digit]) => new Given(cell, digit));

// Light-grey 1x1 underlays forming the two T pentominoes.
const topT = ['R3C2', 'R3C3', 'R3C4', 'R4C3', 'R5C3'];
const bottomT = ['R5C7', 'R6C7', 'R7C6', 'R7C7', 'R7C8'];
const greyCells = [...topT, ...bottomT];
const greySet = new Set(greyCells);

// Each grey cell is smaller than every orthogonally adjacent white cell.
const greySmallerThanWhite = greyCells.flatMap((grey) =>
  graph.neighbours(grey)
    .filter((nbr) => !greySet.has(nbr))
    .map((white) => new GreaterThan(white, grey))
);

return [
  shape,
  ...givens,
  new AllDifferent(...topT),
  new AllDifferent(...bottomT),
  new SameValues(2, ...topT, ...bottomT),
  ...greySmallerThanWhite,
];
