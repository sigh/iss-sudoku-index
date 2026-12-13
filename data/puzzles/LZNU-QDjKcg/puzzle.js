// Title: Royal Hamle Sudoku
// Author: Prasanna Seshadri
// Video: https://www.youtube.com/watch?v=LZNU-QDjKcg
// Source: https://cracking-the-cryptic.web.app/sudoku/QtTFnMHh8L

// Rules (from the video rules panel and clarification):
// 1. Normal 9x9 sudoku rules apply.
// 2. For 1-8, each marked number N appears N cells away in either a
//    horizontal or vertical direction (not both). Under normal sudoku rules,
//    N can appear at most once in the same row and at most once in the same
//    column, so "horizontal or vertical (not both)" is equivalent to N
//    appearing exactly once among the in-grid orthogonal cells at distance N.
// 3. 9s obey the king's move constraint, both as regards each other and
//    marked 9s. As clarified in the video's yellow exclusion zone, each marked
//    9 excludes the digit 9 from its own cell as well as all 8 king's-move
//    neighbours.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Grey circular corner badges (32 total) from the puzzle overlays, grouped by
// marked value 1-8 (distance clues) and 9 (king's-move exclusions).
const markedOneToEight = [
  ['R2C9', 1], ['R6C4', 1], ['R7C8', 1], ['R8C1', 1],
  ['R3C9', 2], ['R5C4', 2], ['R6C8', 2], ['R8C5', 2], ['R9C7', 2],
  ['R1C7', 3], ['R4C6', 3], ['R5C3', 3], ['R7C1', 3],
  ['R4C3', 4], ['R5C6', 4], ['R6C7', 4],
  ['R1C3', 5], ['R4C2', 5],
  ['R2C4', 6], ['R3C2', 6], ['R5C7', 6], ['R6C1', 6], ['R7C9', 6],
  ['R2C5', 7], ['R3C1', 7], ['R8C6', 7],
  ['R2C1', 8], ['R8C9', 8], ['R9C3', 8],
];
const markedNines = ['R3C8', 'R4C9', 'R7C2'];

const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const distanceClues = markedOneToEight.map(([cell, n]) => {
  const targets = orthoDirs
    .map(([dr, dc]) => graph.step(cell, dr * n, dc * n))
    .filter(Boolean);
  return new ContainExact(String(n), ...targets);
});

// Placed 9s cannot be a king's move apart. Orthogonal neighbours are already
// separated by row/column sudoku rules, so only diagonal pairs need a Pair
// constraint (true iff at most one cell is 9), replicated over all 2x2 blocks.
const noAdjacentNineKey = Pair.fnToKey((a, b) => a !== 9 || b !== 9, shape);
const block2x2Origins = graph.cells().filter(c => graph.block(c, 2, 2));
const antiKingNine = graph.makeReplicate([
  new Pair(noAdjacentNineKey, 'NoKing9', 'R1C1', 'R2C2'),
  new Pair(noAdjacentNineKey, 'NoKing9', 'R1C2', 'R2C1'),
], block2x2Origins);

// Each marked 9 forbids digit 9 in its own cell and all king's-move neighbours.
const markedNineExcludedCells = [
  ...new Set(markedNines.flatMap(c => [c, ...graph.kingNeighbours(c)])),
];
const markedNineExclusions = markedNineExcludedCells.map(
  c => new Given(c, 1, 2, 3, 4, 5, 6, 7, 8),
);

return [
  shape,
  ...distanceClues,
  antiKingNine,
  ...markedNineExclusions,
];
