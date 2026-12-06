// Title: October 5, 2023: Matryoshka Sudoku
// Author: clover!
// Video: https://www.youtube.com/watch?v=SuzBgBqaztw
// Source: https://tinyurl.com/y5srv6e5

// Overlapping 4x4, 5x5, 6x6, and 7x7 sudokus stacked top to bottom on a 19x7
// canvas, each sharing one row with the adjacent grid. Within each NxN grid,
// digits 1..N appear once in every row, column, and outlined region (regular
// 2x2 boxes for 4x4, regular 2x3 boxes for 6x6, and irregular regions for 5x5
// and 7x7). Unused canvas cells outside all four grids are pinned to 0;
// ContainExact('1_..._N', ...) on every house keeps 0 and out-of-range digits
// out of each sub-grid.

const shape = new Shape('19x7', '0-7', 'Raw');

const range = (start, count) =>
  Array.from({length: count}, (_, i) => start + i);

const regularBoxes = (r0, c0, size, boxH, boxW) =>
  range(0, size / boxH).flatMap(br =>
    range(0, size / boxW).map(bc =>
      range(0, boxH).flatMap(dr =>
        range(0, boxW).map(dc => [r0 + br * boxH + dr, c0 + bc * boxW + dc]))));

// Irregular 5x5 regions (R4-R8, C2-C6), traced from the drawn red region borders.
const REGIONS_5X5 = [
  [[4, 2], [4, 3], [5, 2], [5, 3], [6, 3]],
  [[4, 4], [4, 5], [4, 6], [5, 4], [6, 4]],
  [[5, 5], [5, 6], [6, 5], [6, 6], [7, 6]],
  [[6, 2], [7, 2], [7, 3], [8, 2], [8, 3]],
  [[7, 4], [7, 5], [8, 4], [8, 5], [8, 6]],
];

// Irregular 7x7 regions (R13-R19, C1-C7), traced from the drawn red region borders.
const REGIONS_7X7 = [
  [[13, 1], [13, 2], [13, 3], [14, 1], [14, 2], [15, 1], [16, 1]],
  [[13, 4], [13, 5], [13, 6], [13, 7], [14, 6], [14, 7], [15, 7]],
  [[14, 3], [14, 4], [14, 5], [15, 2], [15, 3], [15, 4], [15, 5]],
  [[15, 6], [16, 2], [16, 3], [16, 4], [16, 5], [16, 6], [17, 2]],
  [[16, 7], [17, 7], [18, 6], [18, 7], [19, 5], [19, 6], [19, 7]],
  [[17, 1], [18, 1], [18, 2], [19, 1], [19, 2], [19, 3], [19, 4]],
  [[17, 3], [17, 4], [17, 5], [17, 6], [18, 3], [18, 4], [18, 5]],
];

// Sub-grid spans [topRow, leftCol, size] from the drawn outer frame and overlap strips.
const SUBGRIDS = [
  {r0: 1, c0: 2, size: 4, regions: regularBoxes(1, 2, 4, 2, 2)},
  {r0: 4, c0: 2, size: 5, regions: REGIONS_5X5},
  {r0: 8, c0: 1, size: 6, regions: regularBoxes(8, 1, 6, 2, 3)},
  {r0: 13, c0: 1, size: 7, regions: REGIONS_7X7},
];

const inAnySubgrid = (r, c) => SUBGRIDS.some(
  ({r0, c0, size}) => r >= r0 && r < r0 + size && c >= c0 && c < c0 + size);

const houseConstraints = SUBGRIDS.flatMap(({r0, c0, size, regions}) => {
  const digits = range(1, size).join('_');
  const rows = range(0, size).map(dr =>
    range(0, size).map(dc => makeCellId(r0 + dr, c0 + dc)));
  const cols = range(0, size).map(dc =>
    range(0, size).map(dr => makeCellId(r0 + dr, c0 + dc)));
  const regs = regions.map(reg => reg.map(([r, c]) => makeCellId(r, c)));
  return [...rows, ...cols, ...regs].map(
    house => new ContainExact(digits, ...house));
});

// Unused 19x7 canvas cells masked out by the drawn white grid lines.
const outsideConstraints = range(1, 19).flatMap(r =>
  range(1, 7)
    .filter(c => !inAnySubgrid(r, c))
    .map(c => new Given(makeCellId(r, c), 0)));

// Printed givens [row, col, digit] from the puzzle grid.
const GIVENS = [
  [1, 2, 1], [1, 4, 2],
  [4, 3, 3], [4, 5, 4],
  [7, 4, 4], [7, 6, 1],
  [10, 2, 3], [10, 4, 2], [10, 6, 4],
  [13, 1, 4], [13, 3, 1], [13, 5, 5], [13, 7, 7],
  [16, 2, 7], [16, 4, 2], [16, 6, 4],
  [19, 1, 3], [19, 3, 6], [19, 5, 4], [19, 7, 2],
].map(([r, c, digit]) => new Given(makeCellId(r, c), digit));

return [
  shape,
  ...houseConstraints,
  ...outsideConstraints,
  ...GIVENS,
];
