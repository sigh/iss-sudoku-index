// Title: Unique Sum Sudoku
// Author: Jakub Hrazdira
// Video: https://www.youtube.com/watch?v=lt5vDPFrOEE
// Source: https://cracking-the-cryptic.web.app/sudoku/RMrtrJm7qp

// Rules (from the video's on-screen rules panel and spoken confirmation):
// - Normal 9x9 Sudoku rules apply (digits 1-9 in every row, column, and 3x3 box).
// - Standard killer cages with no printed totals: digits cannot repeat within a
//   cage, and every cage must sum to a unique number.
// - The 9 cells along the main diagonal (R1C1..R9C9) are 9 individual single-cell
//   cages (visually 9 separate dashed squares along the main diagonal).
//
// Encoding note:
// - The 9 single-cell diagonal cages must take distinct digits in 1-9, so they
//   exhaust sums 1..9 (Diagonal(-1)).
// - Every multi-cell cage has 2 or 3 distinct digits in 1-9, so its sum cannot be
//   in 1..9 and is at most 7+8+9 = 24, placing all 15 multi-cell sums in 10..24.
// - Widening Shape to 1..15 (restricting board cells back to 1..9) lets one Var
//   per multi-cell cage hold (sum - 9) in 1..15; AllDifferent over those 15 Vars
//   enforces pairwise-distinct sums across all 24 cages with no auxiliary freedom.

const shape = new Shape('9x9', 15);
const graph = cellGraph(shape);

// Drawn givens.
const GIVENS = [
  ['R1C9', 4],
  ['R4C5', 1],
  ['R5C4', 8],
  ['R5C5', 9],
  ['R5C6', 4],
  ['R6C5', 6],
  ['R9C1', 1],
];

// Drawn multi-cell cages (15 cages: eight 2-cell and seven 3-cell).
const CAGES = [
  ['R1C3', 'R1C4'],
  ['R1C5', 'R1C6', 'R1C7'],
  ['R2C1', 'R3C1', 'R4C1'],
  ['R2C3', 'R2C4'],
  ['R2C7', 'R3C7', 'R4C7'],
  ['R2C8', 'R3C8', 'R4C8'],
  ['R5C2', 'R5C3'],
  ['R5C9', 'R6C9'],
  ['R6C1', 'R7C1', 'R8C1'],
  ['R6C2', 'R7C2'],
  ['R7C4', 'R7C5'],
  ['R7C9', 'R8C9'],
  ['R8C5', 'R9C5'],
  ['R9C2', 'R9C3', 'R9C4'],
  ['R9C6', 'R9C7', 'R9C8'],
];

const cageSums = new Var('S', 'cage sums minus 9', CAGES.length);

return [
  shape,
  cageSums,
  // Restrict board cells back to Sudoku digits 1-9.
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  ...GIVENS.map(([cell, digit]) => new Given(cell, digit)),
  // 9 single-cell cages along the main diagonal must have distinct sums 1-9.
  new Diagonal(-1),
  // No repeated digits within each multi-cell cage.
  ...CAGES.map(cells => new Cage(0, ...cells)),
  // Tie each multi-cell cage sum to its shifted Var: sum(cells) - VS_i = 9.
  ...CAGES.map((cells, i) => new Sum(9, ...cells, [cageSums.cell(i + 1), -1])),
  // All 15 multi-cell cage sums (in 10..24) must be pairwise distinct.
  new AllDifferent(...cageSums.cells()),
];
