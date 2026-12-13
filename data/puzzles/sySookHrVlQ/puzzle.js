// Title: Quantum-safe Sudoku
// Author: Chameleon
// Video: https://www.youtube.com/watch?v=sySookHrVlQ
// Source: https://app.crackingthecryptic.com/sudoku/pntP7GhPHF

// Rules: Normal 9x9 sudoku. Black dots separate digits in a 1:2 ratio; white
// dots separate consecutive digits (not all dots given). Single-cell cages
// mark 28 Schrodinger cells: after all regular cells are filled, every
// Schrodinger cell must remain unresolved (each has 2 values that both allow
// for a valid solution).
// Encoded: normal sudoku, all 8 dots, and the unresolved (at-least-2-values)
// condition via one witness completion Var layer per Schrodinger cell.
// Omitted: the universal "exactly 2 values" upper bound (no third value
// allows a valid completion for any Schrodinger cell).

const shape = new Shape('9x9');
const graph = cellGraph('9x9');

// 28 single-cell cages drawn in the grid, in row-major order.
const schrodingerCells = [
  'R1C3', 'R1C5', 'R1C7', 'R1C9',
  'R2C1', 'R2C2', 'R2C5', 'R2C9',
  'R3C3', 'R3C7',
  'R4C1', 'R4C2', 'R4C5', 'R4C7', 'R4C9',
  'R5C5', 'R5C6', 'R5C7', 'R5C9',
  'R6C3', 'R6C6', 'R6C8', 'R6C9',
  'R7C3', 'R7C9',
  'R9C1', 'R9C2', 'R9C8',
];
const schrodingerSet = new Set(schrodingerCells);

// 2 black dots and 6 white dots drawn on cell edges.
const blackDots = [
  ['R9C1', 'R9C2'],
  ['R5C6', 'R6C6'],
];
const whiteDots = [
  ['R1C1', 'R2C1'],
  ['R2C2', 'R2C3'],
  ['R3C6', 'R4C6'],
  ['R5C3', 'R5C4'],
  ['R7C1', 'R7C2'],
  ['R9C3', 'R9C4'],
];

// Pair predicates for dots restated on witness Var layers (BlackDot/WhiteDot
// require adjacent grid cells).
const blackDotKey = Pair.fnToKey((a, b) => a === 2 * b || b === 2 * a, shape);
const whiteDotKey = Pair.fnToKey((a, b) => Math.abs(a - b) === 1, shape);

// Houses and dots that touch at least one Schrodinger cell must also hold in
// each witness completion (regular cells stay fixed to the main grid).
const mixedHouses = graph.rowsColumnsBoxes().filter(
  house => house.some(cell => schrodingerSet.has(cell)));
const touchedBlackDots = blackDots.filter(
  ([a, b]) => schrodingerSet.has(a) || schrodingerSet.has(b));
const touchedWhiteDots = whiteDots.filter(
  ([a, b]) => schrodingerSet.has(a) || schrodingerSet.has(b));

// Witness completion for each Schrodinger cell: a 28-slot Var layer replacing
// the Schrodinger cells while keeping regular cells fixed, differing from the
// main grid at its target cell.
const prefixFor = (i) =>
  'V' + String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));

const witnessConstraints = schrodingerCells.flatMap((target, i) => {
  const overlay = graph.makeOverlay(prefixFor(i), schrodingerCells);
  const inLayer = (cell) => overlay.at(cell) || cell;
  return [
    overlay.toVar(`witness ${target}`),
    new AllDifferent(target, overlay.at(target)),
    ...mixedHouses.map(house => new AllDifferent(...house.map(inLayer))),
    ...touchedBlackDots.map(
      ([a, b]) => new Pair(blackDotKey, 'ratio 1:2', inLayer(a), inLayer(b))),
    ...touchedWhiteDots.map(
      ([a, b]) => new Pair(whiteDotKey, 'consecutive', inLayer(a), inLayer(b))),
  ];
});

return [
  shape,
  ...blackDots.map(([a, b]) => new BlackDot(a, b)),
  ...whiteDots.map(([a, b]) => new WhiteDot(a, b)),
  ...witnessConstraints,
];
