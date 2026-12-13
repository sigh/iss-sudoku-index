// Title: The Roaring Four-Ts
// Author: Aad Van De Wetering
// Video: https://www.youtube.com/watch?v=sccKLN2ln1o
// Source: https://cracking-the-cryptic.web.app/sudoku/Qjn22369th

// Rules:
// - Normal 9x9 sudoku rules apply.
// - The four grey T shapes must contain the same five different digits.
// - A digit in a grey cell is strictly smaller than any orthogonally adjacent white cell.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Givens from the drawn grid.
const givens = [
  new Given('R2C1', 2),
  new Given('R2C8', 6),
  new Given('R2C9', 8),
  new Given('R4C2', 5),
  new Given('R5C9', 1),
  new Given('R6C3', 7),
  new Given('R7C4', 3),
  new Given('R7C5', 8),
];

// Four light-grey (#cfcfcf) T-pentominoes from the drawn underlays.
const tShapes = [
  ['R2C2', 'R2C3', 'R2C4', 'R3C3', 'R4C3'],
  ['R2C8', 'R3C6', 'R3C7', 'R3C8', 'R4C8'],
  ['R6C7', 'R7C7', 'R8C6', 'R8C7', 'R8C8'],
  ['R6C2', 'R7C2', 'R7C3', 'R7C4', 'R8C2'],
];

const greyCells = new Set(tShapes.flat());

const tAllDifferent = tShapes.map((cells) => new AllDifferent(...cells));
const tSameValues = new SameValues(tShapes.length, ...tShapes.flat());

const greySmallerThanWhite = [...greyCells].flatMap((grey) =>
  graph.neighbours(grey)
    .filter((cell) => !greyCells.has(cell))
    .map((white) => new GreaterThan(white, grey))
);

return [
  shape,
  ...givens,
  ...tAllDifferent,
  tSameValues,
  ...greySmallerThanWhite,
];
