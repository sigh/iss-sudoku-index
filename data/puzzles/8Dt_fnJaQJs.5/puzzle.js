// Title: Trio of Trios A
// Author: Sam Cappleman-Lynes
// Video: https://www.youtube.com/watch?v=8Dt_fnJaQJs
// Source: https://app.crackingthecryptic.com/sudoku/rNFffthDhj

// Three linked 6x6 Sudokus ("A Trio of Trios") stacked vertically on an 18x6
// Raw board (values 1-6):
//   - Grid A (rows 1-6):  https://app.crackingthecryptic.com/sudoku/rNFffthDhj
//   - Grid B (rows 7-12): https://app.crackingthecryptic.com/sudoku/bMtQ29Qq7D
//   - Grid C (rows 13-18): https://app.crackingthecryptic.com/sudoku/G7MfBMnB8h
//
// Rules encoded (nothing omitted):
//   - 1-6 must appear once each in every row, column, and 2x3 box of each grid.
//   - Grid A: digits along an arrow sum to the digit in its circle.
//   - Grid B: digits in a cage do not repeat and sum to the given total.
//   - Grid C: digits on each marked diagonal do not repeat.
//   - Across grids: cells carrying the same letter (A-H) hold the same digit.

const shape = new Shape('18x6', '1-6', 'Raw');
const graph = cellGraph(shape);

const GRID_ROW_OFFSET = { A: 0, B: 6, C: 12 };
const at = (grid, r, c) => makeCellId(GRID_ROW_OFFSET[grid] + r, c);

// Standard 6x6 Sudoku houses (rows, columns, 2x3 boxes) across all three grids.
const rowHouses = graph.makeReplicate(
  new AllDifferent(...graph.row('R1C1')),
  Array.from({ length: 18 }, (_, i) => makeCellId(i + 1, 1)),
);
const colHouses = graph.makeReplicate(
  new AllDifferent(...graph.block('R1C1', 6, 1)),
  [1, 7, 13].flatMap(r => [1, 2, 3, 4, 5, 6].map(c => makeCellId(r, c))),
);
const boxHouses = graph.makeReplicate(
  new AllDifferent(...graph.block('R1C1', 2, 3)),
  Array.from({ length: 9 }, (_, i) => 1 + 2 * i)
    .flatMap(r => [1, 4].map(c => makeCellId(r, c))),
);

// Grid A: 4 drawn arrows (bulb first, followed by arm cells).
const gridAArrows = [
  [[3, 2], [2, 3], [1, 4]],
  [[3, 3], [2, 4], [1, 5], [1, 6]],
  [[4, 4], [5, 3], [6, 2], [6, 1]],
  [[6, 3], [5, 4], [4, 5]],
].map(cells => new Arrow(...cells.map(([r, c]) => at('A', r, c))));

// Grid B: 6 drawn killer cages ([total, cells]).
const gridBCages = [
  [8, [[2, 1], [3, 1]]],
  [6, [[2, 2], [2, 3], [3, 2]]],
  [7, [[2, 4], [2, 5], [3, 5]]],
  [10, [[2, 6], [3, 6]]],
  [7, [[4, 2], [5, 2], [5, 3]]],
  [15, [[4, 5], [5, 4], [5, 5]]],
].map(([total, cells]) => new Cage(total, ...cells.map(([r, c]) => at('B', r, c))));

// Grid C: 4 given digits ([row, col, digit]).
const gridCGivens = [
  [1, 3, 3],
  [2, 4, 3],
  [5, 3, 6],
  [6, 4, 1],
].map(([r, c, digit]) => new Given(at('C', r, c), digit));

// Grid C: 2 drawn corner-to-corner blue diagonals (no repeats).
const gridCDiagonals = [
  new AllDifferent(...[1, 2, 3, 4, 5, 6].map(i => at('C', i, i))),
  new AllDifferent(...[1, 2, 3, 4, 5, 6].map(i => at('C', i, 7 - i))),
];

// Cross-grid letter overlays A-H: two cells with the same letter share a digit.
const letterLinks = [
  ['A', ['A', 1, 1], ['C', 1, 1]],
  ['B', ['A', 2, 1], ['C', 2, 1]],
  ['C', ['A', 5, 6], ['C', 5, 6]],
  ['D', ['A', 6, 6], ['C', 6, 6]],
  ['E', ['B', 1, 6], ['C', 1, 6]],
  ['F', ['B', 3, 1], ['C', 3, 1]],
  ['G', ['B', 4, 6], ['C', 4, 6]],
  ['H', ['B', 6, 1], ['C', 6, 1]],
].map(([, [g1, r1, c1], [g2, r2, c2]]) =>
  new SameValues(2, at(g1, r1, c1), at(g2, r2, c2)));

return [
  shape,
  rowHouses,
  colHouses,
  boxHouses,
  ...gridAArrows,
  ...gridBCages,
  ...gridCGivens,
  ...gridCDiagonals,
  ...letterLinks,
];
