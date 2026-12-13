// Title: Chained Killer Sudoku
// Author: Shinya
// Video: https://www.youtube.com/watch?v=TS7Ogev2i34
// Source: https://cracking-the-cryptic.web.app/sudoku/drTGfJmMQm

// Rules (from the video's on-screen rules panel):
// - Normal 9x9 Sudoku rules apply.
// - Every dotted cage may contain a number only once (23 no-total cages).
// - Sums of digits in cages connected by a chain link differ by exactly 1
//   (no negative constraint on unlinked neighbouring cages).
// - Arrows between cells point to the smaller of the two cells.

// Drawn dotted cages (23 cages partitioning the 9x9 grid, no printed totals).
const cages = [
  ['R3C1', 'R2C1', 'R1C1', 'R1C2', 'R1C3', 'R1C4', 'R1C5', 'R1C6'],
  ['R1C7', 'R1C8', 'R1C9', 'R2C9', 'R3C9', 'R4C9'],
  ['R2C8', 'R3C8', 'R4C8', 'R5C8'],
  ['R5C9', 'R6C9', 'R7C9', 'R8C9', 'R9C9', 'R9C8'],
  ['R9C7', 'R9C6', 'R9C5', 'R9C4', 'R9C3', 'R9C2'],
  ['R9C1', 'R8C1', 'R7C1', 'R6C1', 'R5C1', 'R4C1'],
  ['R2C2', 'R3C2', 'R4C2', 'R5C2'],
  ['R6C2', 'R7C2'],
  ['R8C2'],
  ['R8C3', 'R8C4', 'R8C5'],
  ['R8C6', 'R8C7', 'R8C8'],
  ['R6C8', 'R7C8', 'R7C7'],
  ['R7C6', 'R7C5', 'R7C4'],
  ['R7C3', 'R6C3', 'R5C3'],
  ['R4C3', 'R3C3'],
  ['R2C3'],
  ['R2C4', 'R3C4'],
  ['R2C5', 'R2C6', 'R2C7'],
  ['R3C5', 'R3C6'],
  ['R3C7', 'R4C7', 'R5C7', 'R6C7'],
  ['R4C4', 'R4C5', 'R4C6', 'R5C6'],
  ['R5C4', 'R5C5'],
  ['R6C4', 'R6C5', 'R6C6'],
];

const cageOfCell = new Map(
  cages.flatMap((cells) => cells.map((cell) => [cell, cells]))
);

// Drawn chain links (18 rounded ovals straddling cage borders).
const chainLinkEdges = [
  ['R2C3', 'R3C3'],
  ['R5C8', 'R6C8'],
  ['R7C8', 'R8C8'],
  ['R4C3', 'R5C3'],
  ['R4C5', 'R5C5'],
  ['R5C5', 'R6C5'],
  ['R4C9', 'R5C9'],
  ['R3C4', 'R3C5'],
  ['R3C6', 'R3C7'],
  ['R1C6', 'R1C7'],
  ['R2C7', 'R2C8'],
  ['R4C7', 'R4C8'],
  ['R9C7', 'R9C8'],
  ['R8C5', 'R8C6'],
  ['R5C2', 'R5C3'],
  ['R7C2', 'R7C3'],
  ['R8C2', 'R8C3'],
  ['R9C1', 'R9C2'],
];

// Drawn border-crossing arrows, ordered [tail (larger), head (smaller)].
const arrows = [
  ['R7C1', 'R6C1'],
  ['R5C2', 'R4C2'],
  ['R9C4', 'R9C5'],
  ['R9C6', 'R9C5'],
  ['R3C5', 'R3C6'],
  ['R3C6', 'R4C6'],
];

// |sum(cageA) - sum(cageB)| === 1 encoded as sum(A) - sum(B) = 1 OR sum(B) - sum(A) = 1.
const chainLinks = chainLinkEdges.map(([cellA, cellB]) => {
  const cageA = cageOfCell.get(cellA);
  const cageB = cageOfCell.get(cellB);
  return new Or([
    new Sum(1, ...cageA, ...cageB.map((c) => [c, -1])),
    new Sum(1, ...cageB, ...cageA.map((c) => [c, -1])),
  ]);
});

return [
  new Shape('9x9'),
  ...cages.map((cells) => new Cage(0, ...cells)),
  ...chainLinks,
  ...arrows.map(([larger, smaller]) => new GreaterThan(larger, smaller)),
];
