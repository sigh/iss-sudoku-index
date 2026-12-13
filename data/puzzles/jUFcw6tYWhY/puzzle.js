// Title: PiE Are Squared
// Author: Nathan Gilbert
// Video: https://www.youtube.com/watch?v=jUFcw6tYWhY
// Source: https://cracking-the-cryptic.web.app/sudoku/2DgHftDF3D

// Rules (from video rules panel and spoken confirmation):
// - Normal 9x9 sudoku rules apply.
// - Outside clues give the sum of digits sandwiched between 1 and 9 in that
//   row or column.
// - Killer cages: digits do not repeat within a cage, and the sum of the
//   digits in each cage must be a square number.
// Note: Shading on the P, I, and E cages in the web app is decorative only
// (absent from the video grid and unmentioned in the rules).

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Outside sandwich clues from top/left text overlays.
const sandwiches = [
  [3, graph.column(1)], [14, graph.column(3)], [15, graph.column(5)],
  [9, graph.column(7)], [27, graph.column(9)],
  [27, graph.row(2)], [18, graph.row(4)], [28, graph.row(6)],
  [18, graph.row(8)],
].map(([total, cells]) => Sandwich.fromCells(total, cells, geometry));

// All 23 cages from the drawn dashed cage regions (R7C9 is uncaged).
const cages = [
  ['R1C1'],
  ['R1C2', 'R1C3', 'R1C4'],
  ['R1C5', 'R1C6', 'R2C4', 'R2C5', 'R2C6', 'R3C4', 'R3C5', 'R3C6'],
  ['R2C7'],
  ['R3C7'],
  ['R1C7', 'R1C8', 'R2C8', 'R3C8'],
  ['R1C9', 'R2C9', 'R3C9'],
  ['R2C1', 'R2C2', 'R2C3', 'R3C1', 'R3C2', 'R3C3', 'R4C1'],
  ['R4C4', 'R4C5', 'R4C6', 'R5C5', 'R6C4', 'R6C5', 'R6C6'],
  ['R6C7', 'R6C8', 'R6C9', 'R7C7', 'R7C8', 'R8C7', 'R8C8', 'R8C9'],
  ['R4C9', 'R5C6', 'R5C7', 'R5C8', 'R5C9'],
  ['R4C7', 'R4C8'],
  ['R4C2'],
  ['R4C3', 'R5C2', 'R5C3', 'R5C4', 'R6C2', 'R7C2'],
  ['R5C1', 'R6C1'],
  ['R7C1', 'R8C1', 'R9C1'],
  ['R8C2', 'R8C3', 'R9C2', 'R9C3'],
  ['R6C3', 'R7C3', 'R7C4', 'R7C5', 'R8C4', 'R9C4'],
  ['R8C5', 'R8C6', 'R9C5'],
  ['R7C6'],
  ['R9C6', 'R9C7'],
  ['R9C8'],
  ['R9C9'],
];

// Square totals reachable by n distinct digits in 1..9:
// min sum = n(n+1)/2, max sum = n(19-n)/2.
const squareSumsForLength = (n) => {
  const minSum = (n * (n + 1)) / 2;
  const maxSum = (n * (19 - n)) / 2;
  const sums = [];
  for (let k = 1; k * k <= maxSum; k++) {
    if (k * k >= minSum) sums.push(k * k);
  }
  return sums;
};

// Each cage has distinct digits (Cage) and a square sum:
// - 1-cell cages restrict the cell to {1, 4, 9} via Given alongside Cage(0).
// - 7- and 8-cell cages have only one reachable square sum (36), so Cage(36).
// - Other cages factor out Cage(0) (unconditional AllDifferent) and disjoin
//   the reachable square totals with Or(Sum(...)).
const cageConstraints = cages.flatMap((cells) => {
  const sums = squareSumsForLength(cells.length);
  if (cells.length === 1) {
    return [new Cage(0, ...cells), new Given(cells[0], ...sums)];
  }
  if (sums.length === 1) {
    return [new Cage(sums[0], ...cells)];
  }
  return [
    new Cage(0, ...cells),
    new Or(sums.map((s) => new Sum(s, ...cells))),
  ];
});

return [
  new Shape('9x9'),
  ...sandwiches,
  ...cageConstraints,
];
