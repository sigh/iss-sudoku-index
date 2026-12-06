// Title: Samurai Sudoku
// Author: Angelo
// Video: https://www.youtube.com/watch?v=LEpobQHVVIg
// Source: https://app.crackingthecryptic.com/sudoku/bRdpR6rNrb

// Rules: Five overlapping 9x9 classic sudokus on a 21x21 canvas (top-left,
// top-right, centre, bottom-left, bottom-right), where each corner grid shares
// one yellow 3x3 box with the centre grid. Normal sudoku rules (digits 1-9 in
// every row, column, and 3x3 box) apply within each of the five sub-grids.
//
// Model: 21x21 Raw grid with values 0-9. Cells in the four grey outside regions
// are pinned to 0; every row, column, and 3x3 box of all five sub-grids uses
// ContainExact('1_2_3_4_5_6_7_8_9', ...), which enforces distinct 1-9 and keeps
// 0 out of all playable cells.

const shape = new Shape('21x21', '0-9', 'Raw');
const graph = cellGraph(shape);

// Top-left [row, col] of each 9x9 sub-grid: TL, TR, centre, BL, BR.
const ORIGINS = [[1, 1], [1, 13], [7, 7], [13, 1], [13, 13]];
const inGrid = (r, c) => ORIGINS.some(([r0, c0]) =>
  r >= r0 && r < r0 + 9 && c >= c0 && c < c0 + 9);

const DIGITS = '1_2_3_4_5_6_7_8_9';

// Replicate one row, one column, and one 3x3 box ContainExact template across
// the five sub-grids (deduplicating the four shared boxes by top-left cell).
const rowStarts = ORIGINS.flatMap(([r0, c0]) =>
  Array.from({length: 9}, (_, i) => makeCellId(r0 + i, c0)));
const colStarts = ORIGINS.flatMap(([r0, c0]) =>
  Array.from({length: 9}, (_, i) => makeCellId(r0, c0 + i)));
const boxStarts = [...new Set(ORIGINS.flatMap(([r0, c0]) =>
  Array.from({length: 9}, (_, i) =>
    makeCellId(r0 + 3 * Math.floor(i / 3), c0 + 3 * (i % 3)))))];

const houseConstraints = [
  graph.makeReplicate(
    new ContainExact(DIGITS, ...graph.block('R1C1', 1, 9)),
    rowStarts),
  graph.makeReplicate(
    new ContainExact(DIGITS, ...graph.block('R1C1', 9, 1)),
    colStarts),
  graph.makeReplicate(
    new ContainExact(DIGITS, ...graph.block('R1C1', 3, 3)),
    boxStarts),
];

// Pin the 72 grey non-playable cells outside all five sub-grids to 0.
const outsideCells = graph.cells().filter(cell => {
  const {row, col} = parseCellId(cell);
  return !inGrid(row, col);
});
const outsideConstraints = [
  graph.makeReplicate(new Given('R1C1', 0), outsideCells),
];

// 96 given digits transcribed from the puzzle's cell values as [row, col, digit].
const givenConstraints = [
  [1, 1, 3], [1, 9, 7], [1, 13, 6], [1, 14, 5], [1, 19, 1],
  [2, 3, 6], [2, 6, 9], [2, 15, 8], [2, 17, 7], [2, 19, 3], [2, 20, 9],
  [3, 1, 9], [3, 2, 2], [3, 3, 1], [3, 7, 4], [3, 9, 8], [3, 17, 3], [3, 21, 6],
  [4, 1, 1], [4, 4, 8], [4, 15, 5], [4, 16, 7], [4, 18, 2],
  [5, 2, 4], [5, 4, 6], [5, 8, 2], [5, 13, 4], [5, 16, 8], [5, 21, 9],
  [6, 2, 3], [6, 4, 4], [6, 5, 7], [6, 19, 8], [6, 21, 1],
  [7, 3, 5], [7, 6, 2], [7, 11, 5], [7, 18, 3],
  [8, 1, 2], [8, 3, 4], [8, 4, 3], [8, 18, 7],
  [9, 5, 6], [9, 16, 2], [9, 21, 8],
  [10, 7, 9], [10, 10, 6],
  [11, 7, 4], [11, 8, 3], [11, 11, 7], [11, 12, 5], [11, 15, 6],
  [12, 11, 9], [12, 13, 8],
  [13, 4, 9], [13, 5, 2], [13, 17, 3], [13, 19, 8],
  [14, 4, 8], [14, 9, 7], [14, 18, 6], [14, 20, 3],
  [15, 6, 4], [15, 8, 9], [15, 13, 6], [15, 21, 2],
  [16, 2, 4], [16, 8, 1], [16, 14, 6], [16, 20, 7],
  [17, 5, 8], [17, 9, 2], [17, 14, 8], [17, 15, 1], [17, 19, 5],
  [18, 2, 9], [18, 3, 7], [18, 15, 3], [18, 18, 1],
  [19, 5, 5], [19, 8, 6], [19, 13, 9], [19, 18, 8], [19, 20, 6], [19, 21, 4],
  [20, 1, 3], [20, 2, 8], [20, 9, 1], [20, 16, 1],
  [21, 1, 6], [21, 5, 1], [21, 8, 4], [21, 9, 5], [21, 16, 2], [21, 18, 4], [21, 20, 5],
].map(([r, c, digit]) => new Given(makeCellId(r, c), digit));

return [
  shape,
  ...houseConstraints,
  ...outsideConstraints,
  ...givenConstraints,
];
