// Title: Conspectus
// Author: Nicolas Duhail
// Video: https://www.youtube.com/watch?v=HhgIVs7D6To
// Source: https://sudokupad.app/xz7i0uvh8t

// Rules encoded:
// - Normal 9x9 sudoku rules (digits 1-9, standard 3x3 boxes).
// - Digits must not repeat within each of the 14 cages (no printed totals).
// - Each cage has an integer arithmetic mean (sum / size); cages of the same
//   size share the same mean, and cages of different sizes have distinct means.
//   For distinct digits in 1..9 and size >= 2, every integer mean lies in 2..8,
//   so one 1..9 Var cell per distinct size (2, 3, 4, 5, 6, 7) represents it.
// - Two black Kropki dots (no negative constraint).
// Omissions: none. (Cage fill colors only duplicate cage size grouping.)

// Drawn geometry: 14 cages in source order, with no printed totals.
const cages = [
  ['R1C1', 'R1C2', 'R1C3', 'R1C4', 'R1C5', 'R1C6', 'R1C7'],
  ['R1C9', 'R2C9', 'R3C9', 'R4C9', 'R5C9', 'R6C9', 'R7C9'],
  ['R9C3', 'R9C4', 'R9C5', 'R9C6', 'R9C7', 'R9C8', 'R9C9'],
  ['R3C1', 'R4C1', 'R5C1', 'R6C1', 'R7C1', 'R8C1', 'R9C1'],
  ['R6C4', 'R6C5', 'R6C6', 'R7C5'],
  ['R7C4', 'R8C2', 'R8C3', 'R8C4', 'R8C5', 'R9C2'],
  ['R7C2', 'R7C3'],
  ['R7C6', 'R7C7', 'R7C8', 'R8C6', 'R8C8', 'R8C9'],
  ['R1C8', 'R2C7', 'R2C8', 'R3C7', 'R3C8'],
  ['R3C5', 'R4C4', 'R4C5'],
  ['R5C3', 'R5C4', 'R5C5'],
  ['R4C6', 'R5C6', 'R5C7'],
  ['R2C4', 'R2C5', 'R2C6', 'R3C4', 'R3C6'],
  ['R2C1', 'R2C2', 'R2C3', 'R3C2', 'R3C3'],
];

// Drawn geometry: 2 edge-centered solid black circles.
const blackDots = [
  ['R5C5', 'R6C5'],
  ['R2C8', 'R2C9'],
];

const cageSizes = [...new Set(cages.map(c => c.length))].sort((a, b) => a - b);
const meanVar = new Var('M', 'Cage means', cageSizes.length);
const meanCellBySize = new Map(
  cageSizes.map((size, i) => [size, meanVar.cell(i + 1)])
);

const cageConstraints = cages.flatMap(cells => {
  const size = cells.length;
  const meanCell = meanCellBySize.get(size);
  return [
    new Cage(0, ...cells),
    // sum(cells) - size * mean = 0 enforces integer mean equal to meanCell.
    new Sum(0, ...cells, [meanCell, -size]),
  ];
});

return [
  new Shape('9x9'),
  meanVar,
  new AllDifferent(...meanVar.cells()),
  ...cageConstraints,
  ...blackDots.map(([a, b]) => new BlackDot(a, b)),
];
