// Title: Aquarium (Puzzle 1)
// Author: Chiel Beenhakker
// Video: https://www.youtube.com/watch?v=aA0sp67x9aI
// Source: https://cracking-the-cryptic.web.app/sudoku/nM4nBRHQJH

// Not a digit Sudoku: colour every cell of the 10x10 grid green or blue.
//
// Rules encoded here:
//  - Within a region, cells located in the same row are either all blue or all
//    green.
//  - In a region, when a row is blue, all cells below that row in the same
//    region must be blue as well; there can be fully green or fully blue
//    regions.
//  - Outside clues (<3, 3, >3) indicate how many cells are blue in that row or
//    column.
//  - "'Over 3' may not mean a multiple of 3": a >3 clue allows 4, 5, 7, 8, or
//    10 blue cells (not 6 or 9).
//  - All rows and columns must contain at least one blue cell: a <3 clue allows
//    1 or 2 blue cells (while 3 and >3 already force >= 3).
//
// Model: a Raw 10x10 grid with values GREEN = 0 and BLUE = 1, so a lane's sum
// is its blue-cell count and non-decreasing order down a region encodes gravity.

const GREEN = 0, BLUE = 1;
const shape = new Shape('10x10', '0-1', 'Raw');
const graph = cellGraph(shape);
const rows = graph.rows();
const columns = graph.columns();

// The 21 drawn irregular regions, one array of [row, col] per region (1-indexed),
// transcribed from the puzzle's region borders and covering all 100 cells.
const regionRowCol = [
  [[1, 1], [1, 2], [1, 3], [2, 1], [3, 1], [4, 1]],
  [[1, 7], [1, 9], [2, 7], [2, 9], [3, 7], [3, 8], [3, 9], [4, 8], [5, 8]],
  [[2, 2], [2, 3], [2, 4], [3, 2], [4, 2], [5, 2], [5, 3], [5, 4]],
  [[4, 3], [4, 4], [4, 5], [4, 6], [4, 7], [5, 5], [6, 5], [7, 5], [8, 5]],
  [[6, 2], [6, 3], [6, 4], [7, 4], [8, 3], [8, 4], [9, 4], [10, 2], [10, 3], [10, 4]],
  [[6, 6], [6, 7], [6, 8], [7, 6], [8, 6], [9, 6], [9, 7], [9, 8]],
  [[7, 1], [7, 2], [7, 3], [8, 2]],
  [[7, 7], [7, 8], [8, 7], [8, 8]],
  [[8, 1], [9, 1], [9, 2], [9, 3], [10, 1]],
  [[9, 5], [10, 5], [10, 6], [10, 7]],
  [[5, 1], [6, 1]],
  [[1, 4], [1, 5], [1, 6]],
  [[2, 5], [2, 6]],
  [[3, 3], [3, 4], [3, 5], [3, 6]],
  [[1, 8], [2, 8]],
  [[1, 10], [2, 10], [3, 10], [4, 9], [4, 10]],
  [[5, 9], [5, 10], [6, 9]],
  [[6, 10], [7, 9], [7, 10]],
  [[8, 10], [9, 10], [10, 10]],
  [[8, 9], [9, 9], [10, 8], [10, 9]],
  [[5, 6], [5, 7]],
];
const regionCells = regionRowCol.map(
  cells => cells.map(([row, col]) => makeCellId(row, col)));

// Group each region's cells by grid row so non-adjacent cells in the same
// region and row (e.g. R1C7 and R1C9 in region B) are unified together.
const regionRowGroups = regionCells.map(cells => {
  const byRow = new Map();
  for (const cell of cells) {
    const row = parseCellId(cell).row;
    if (!byRow.has(row)) byRow.set(row, []);
    byRow.get(row).push(cell);
  }
  return byRow;
});

const rowUniformity = regionRowGroups.flatMap(byRow =>
  [...byRow.values()]
    .filter(cells => cells.length > 1)
    .map(cells => new SameValues(cells.length, ...cells)));

// Pair predicate a <= b on GREEN (0) < BLUE (1): chained across consecutive
// occupied rows of each region (using one representative per uniform row), so
// a blue row forces every lower row in that region to be blue as well.
const notDecreasing = Pair.fnToKey((a, b) => a <= b, shape);
const rowOrdering = regionRowGroups.flatMap(byRow => {
  const occupied = [...byRow.keys()].sort((a, b) => a - b);
  const pairs = [];
  for (let i = 1; i < occupied.length; i++) {
    pairs.push(new Pair(
      notDecreasing, 'aquarium-row-order',
      byRow.get(occupied[i - 1])[0], byRow.get(occupied[i])[0]));
  }
  return pairs;
});

// Counts BLUE (1) cells along a 10-cell lane for "<3" with at-least-one-blue.
// State is the running blue count (0..2); a third blue cell rejects, and accept
// requires 1 or 2 blue cells.
const under3Spec = NFA.encodeSpec({
  startState: 0,
  transition: (count, v) => {
    const next = count + (v === BLUE ? 1 : 0);
    return next <= 2 ? next : undefined;
  },
  accept: count => count >= 1 && count <= 2,
}, shape);

// Counts BLUE (1) cells along a 10-cell lane for ">3" with "'Over 3' may not
// mean a multiple of 3". State is the running blue count (0..10), and accept
// requires count > 3 and count % 3 !== 0 (i.e. 4, 5, 7, 8, or 10).
const over3Spec = NFA.encodeSpec({
  startState: 0,
  transition: (count, v) => {
    const next = count + (v === BLUE ? 1 : 0);
    return next <= 10 ? next : undefined;
  },
  accept: count => count > 3 && count % 3 !== 0,
}, shape);

// Outside blue-count clues, transcribed from the 20 margin text overlays.
const colClues = ['<3', '<3', '<3', '3', '3', '>3', '>3', '>3', '3', '3'];
const rowClues = ['3', '3', '3', '3', '>3', '3', '3', '3', '3', '>3'];

const laneConstraint = (clue, cells) => {
  if (clue === '3') return new Sum(3, ...cells);
  if (clue === '<3') return new NFA(under3Spec, 'under-3-blue', cells);
  return new NFA(over3Spec, 'over-3-non-mult-3-blue', cells);
};

const outsideClues = [
  ...columns.map((cells, i) => laneConstraint(colClues[i], cells)),
  ...rows.map((cells, i) => laneConstraint(rowClues[i], cells)),
];

return [
  shape,
  ...rowUniformity,
  ...rowOrdering,
  ...outsideClues,
];
