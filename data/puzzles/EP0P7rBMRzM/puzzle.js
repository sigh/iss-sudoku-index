// Title: 4x4 Magic Square Sudoku
// Author: Cam Dennis
// Video: https://www.youtube.com/watch?v=EP0P7rBMRzM
// Source: https://cracking-the-cryptic.web.app/sudoku/3prpjHRNbf

// Rules encoded:
// - Normal 9x9 Sudoku (digits 1-9 once per row, column, and 3x3 box).
// - The 16 purple diamond cells form a rotated 4x4 magic square using the
//   numbers 1-16 once each, whose 4 rotated rows, 4 rotated columns, and 2
//   rotated diagonals add to an identical total.
// - Numbers 10-16 are shown as 1-7 in the grid (modulo 9: 1-9 appear as 1-9,
//   and 10-16 appear as 1-7).
// Nothing is omitted.

// Widened to 16 values so the magic-square Var layer holds 1-16 directly;
// grid cells are restricted back to 1-9.
const shape = new Shape('9x9', 16);
const graph = cellGraph(shape);

// 17 given digits from the puzzle grid.
const givens = [
  ['R1C4', 6], ['R1C5', 9], ['R1C9', 2],
  ['R2C1', 4],
  ['R3C2', 9], ['R3C6', 8],
  ['R4C9', 5],
  ['R5C4', 9], ['R5C6', 5],
  ['R7C4', 5], ['R7C7', 4], ['R7C8', 7],
  ['R8C7', 8], ['R8C9', 6],
  ['R9C1', 6], ['R9C5', 1], ['R9C6', 7],
];

// 16 purple-shaded cells forming a rotated 4x4 diamond: rows run NW-SE and
// columns run NE-SW.
const magicGrid = [
  ['R2C5', 'R3C6', 'R4C7', 'R5C8'],
  ['R3C4', 'R4C5', 'R5C6', 'R6C7'],
  ['R4C3', 'R5C4', 'R6C5', 'R7C6'],
  ['R5C2', 'R6C3', 'R7C4', 'R8C5'],
];
const purpleCells = magicGrid.flat();
const magic = graph.makeOverlay('VM', purpleCells);

const magicRows = [0, 1, 2, 3].map(u => magic.at(magicGrid[u]));
const magicCols = [0, 1, 2, 3].map(v => magic.at(magicGrid.map(row => row[v])));
const magicDiags = [
  magic.at([0, 1, 2, 3].map(i => magicGrid[i][i])),
  magic.at([0, 1, 2, 3].map(i => magicGrid[i][3 - i])),
];

// Ties each purple grid cell (digit 1-9) to its magic-square value (1-16):
// 1-9 map to 1-9, and 10-16 map to 1-7 (modulo 9).
const mod9Key = Pair.fnToKey(
  (digit, magicValue) => digit === ((magicValue - 1) % 9) + 1,
  shape,
);

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  magic.toVar('Magic square value'),
  ...givens.map(([cell, digit]) => new Given(cell, digit)),
  new AllDifferent(...magic.at(purpleCells)),
  new EqualSum(...magicRows, ...magicCols, ...magicDiags),
  ...purpleCells.map(c => new Pair(mod9Key, 'mod 9', c, magic.at(c))),
];
