// Title: Isolation Sudoku
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=A7cw7tVGbmc
// Source: https://cracking-the-cryptic.web.app/sudoku/mdRHm2ffH8

// Rules (from the video's on-screen rules panel and spoken introduction):
// - Normal 9x9 Sudoku rules apply.
// - Normal killer sudoku rules apply: digits do not repeat within a cage, and
//   cages with a printed total sum to that total.
// - Isolation: every digit is only allowed to appear in one of two orthogonally
//   adjacent cages, not both (corner touches do not count).

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Drawn 32-cage partition of the 9x9 grid (16 totaled, 16 untotaled).
const cages = [
  { total: 0, cells: ['R1C1', 'R2C1', 'R3C1', 'R2C2'] },
  { total: 15, cells: ['R1C2', 'R1C3'] },
  { total: 15, cells: ['R2C3', 'R3C3', 'R3C2'] },
  { total: 12, cells: ['R1C4', 'R1C5', 'R1C6'] },
  { total: 0, cells: ['R3C4', 'R2C4', 'R2C5'] },
  { total: 9, cells: ['R3C5', 'R4C5'] },
  { total: 0, cells: ['R2C6'] },
  { total: 10, cells: ['R3C6', 'R4C6'] },
  { total: 0, cells: ['R1C7', 'R1C8', 'R1C9'] },
  { total: 27, cells: ['R2C7', 'R3C7', 'R2C8', 'R2C9'] },
  { total: 0, cells: ['R3C8', 'R3C9', 'R4C9'] },
  { total: 16, cells: ['R4C8', 'R5C8', 'R6C8'] },
  { total: 0, cells: ['R5C9', 'R6C9'] },
  { total: 0, cells: ['R4C7'] },
  { total: 0, cells: ['R5C7', 'R6C7'] },
  { total: 16, cells: ['R9C8', 'R9C9', 'R7C9', 'R8C9'] },
  { total: 0, cells: ['R7C8', 'R8C8'] },
  { total: 0, cells: ['R7C7', 'R8C7'] },
  { total: 9, cells: ['R9C7', 'R9C6'] },
  { total: 10, cells: ['R7C6', 'R8C6'] },
  { total: 15, cells: ['R7C4', 'R8C4', 'R7C5'] },
  { total: 0, cells: ['R8C5', 'R9C5', 'R9C4'] },
  { total: 15, cells: ['R7C1', 'R7C2', 'R8C2'] },
  { total: 0, cells: ['R7C3', 'R8C3'] },
  { total: 15, cells: ['R8C1', 'R9C1', 'R9C2', 'R9C3'] },
  { total: 16, cells: ['R4C1', 'R5C1'] },
  { total: 8, cells: ['R6C1', 'R6C2', 'R6C3'] },
  { total: 0, cells: ['R5C2', 'R4C2', 'R4C3'] },
  { total: 0, cells: ['R5C3', 'R5C4'] },
  { total: 0, cells: ['R4C4'] },
  { total: 0, cells: ['R5C5', 'R6C5', 'R6C4'] },
  { total: 10, cells: ['R5C6', 'R6C6'] },
];

const killerCages = cages
  .filter(({ total }) => total > 0)
  .map(({ total, cells }) => new Cage(total, ...cells));

// No repeats within each cage plus disjoint digit sets across every pair of
// orthogonally adjacent cages is equivalent to AllDifferent over their union.
// Every cage in this partition has at least one orthogonal neighbour, so these
// unions also enforce no-repeats inside the 16 untotaled cages.
const cageOf = new Map(
  cages.flatMap(({ cells }, i) => cells.map(c => [c, i]))
);
const adjacentPairs = [...new Set(
  cages.flatMap(({ cells }, i) =>
    cells.flatMap(c =>
      graph.neighbours(c)
        .map(n => cageOf.get(n))
        .filter(j => j !== undefined && j > i)
        .map(j => `${i},${j}`)
    )
  )
)].map(key => key.split(',').map(Number));

const isolationConstraints = adjacentPairs.map(
  ([i, j]) => new AllDifferent(...cages[i].cells, ...cages[j].cells)
);

return [
  shape,
  ...killerCages,
  ...isolationConstraints,
];
