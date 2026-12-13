// Title: What's in a Name
// Author: Xi
// Video: https://www.youtube.com/watch?v=NEHtRZBNU28
// Source: https://sudokupad.app/op6i0frj9g

// Rules encoded:
// - Normal 9x9 Sudoku (shape widened to 0-9 so ignored cage cells can take
//   effective value 0; board cells are restricted back to 1-9).
// - Letter-to-digit mapping: each digit maps to a letter; different digits may
//   share a letter, while different letters always correspond to different
//   digits (encoded directly as AllDifferent between every pair of differently
//   lettered cells that do not already share a Sudoku house).
// - Cages with globally ignored digits: digits in cages cannot repeat (every
//   cage lies inside a single 3x3 box), and some globally fixed subset of
//   digits contributes 0 to every cage total while the remaining digits
//   contribute their face value.
// - Thermometers: digits strictly increase from bulb to tip.
//
// Omitted rule:
// - "This puzzle contains as many 3s in corners as possible." Maximising a
//   count over the set of grids satisfying the other rules is not expressible
//   as a per-grid ISS constraint.

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

// Board cells hold standard Sudoku digits 1-9; value 0 is reserved for ignored
// cage contributions in the auxiliary Var groups.
const boardDigits = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);

// Drawn cages (total and cell list). Every cage lies within one 3x3 box, so
// normal Sudoku already enforces no repeated digits within each cage.
const CAGES = [
  [17, ['R4C4', 'R4C5', 'R4C6', 'R5C4', 'R5C5', 'R5C6', 'R6C4', 'R6C5', 'R6C6']],
  [7, ['R8C8']],
  [4, ['R1C4', 'R1C5']],
  [2, ['R7C1', 'R7C2', 'R7C3', 'R8C1', 'R8C2']],
  [6, ['R5C7', 'R5C8', 'R5C9']],
  [11, ['R6C1', 'R6C2', 'R6C3']],
  [6, ['R2C1', 'R2C2', 'R2C3']],
  [1, ['R8C4', 'R8C5', 'R8C6']],
  [2, ['R4C1', 'R4C2', 'R4C3']],
];

// Drawn thermometers, ordered from bulb to tip.
const THERMOS = [
  ['R3C4', 'R3C5', 'R3C6', 'R2C6'],
  ['R9C5', 'R9C6', 'R9C7', 'R9C8'],
  ['R1C2', 'R1C3', 'R2C3', 'R3C3'],
];

// Drawn letter overlays grouped by letter.
const LETTER_CELLS = {
  A: ['R2C1', 'R2C8', 'R2C9', 'R4C1', 'R4C2', 'R4C3', 'R5C7', 'R5C9'],
  H: ['R5C8', 'R6C3'],
  I: ['R2C5', 'R6C1'],
  K: ['R3C7', 'R6C9', 'R9C3'],
  N: ['R2C6', 'R3C2', 'R8C4'],
  R: ['R1C7', 'R6C2', 'R8C1'],
  T: ['R2C7', 'R4C6', 'R8C3'],
};

// VF[d] holds the global cage contribution of digit d (1..9): either 0 if d is
// ignored in all cages, or d itself if d is counted in all cages.
const digitContribVar = new Var('F', 'global cage contribution per digit', 9);
const digitContribCells = Array.from(
  { length: 9 },
  (_, i) => digitContribVar.cell(i + 1),
);
const digitContribDomains = digitContribCells.map(
  (cell, i) => new Given(cell, 0, i + 1),
);
// "Some digits must be ignored for cage totals."
const someIgnored = new ContainAtLeast('0', ...digitContribCells);

// VE holds the effective cage contribution (0 or face value) of each cell
// appearing in a cage; ValueIndexing maps board digit d in 1..9 to VF[d].
const cageCells = CAGES.flatMap(([, cells]) => cells);
const effVar = new Var('E', 'effective cage cell values', cageCells.length);
const effCellByBoard = Object.fromEntries(
  cageCells.map((cell, i) => [cell, effVar.cell(i + 1)]),
);
const effLookups = cageCells.map(
  cell => new ValueIndexing(effCellByBoard[cell], cell, ...digitContribCells),
);
const cageSums = CAGES.map(
  ([total, cells]) => new Sum(total, ...cells.map(cell => effCellByBoard[cell])),
);

// Different letters always correspond to different digits: require every pair
// of cells carrying distinct letters (not already sharing a Sudoku house) to
// hold different digits.
const housesByCell = new Map(graph.cells().map(cell => [cell, new Set()]));
graph.rowsColumnsBoxes().forEach((house, houseIdx) => {
  house.forEach(cell => housesByCell.get(cell).add(houseIdx));
});
const sharesHouse = (a, b) => {
  const ha = housesByCell.get(a);
  for (const h of housesByCell.get(b)) {
    if (ha.has(h)) return true;
  }
  return false;
};
const letterEntries = Object.entries(LETTER_CELLS).flatMap(
  ([letter, cells]) => cells.map(cell => [letter, cell]),
);
const letterConstraints = letterEntries.flatMap(([letterA, cellA], i) =>
  letterEntries
    .slice(i + 1)
    .filter(([letterB, cellB]) => letterA !== letterB && !sharesHouse(cellA, cellB))
    .map(([, cellB]) => new AllDifferent(cellA, cellB)),
);

const thermoConstraints = THERMOS.map(cells => new Thermo(...cells));

return [
  shape,
  boardDigits,
  digitContribVar,
  ...digitContribDomains,
  someIgnored,
  effVar,
  ...effLookups,
  ...cageSums,
  ...letterConstraints,
  ...thermoConstraints,
];
