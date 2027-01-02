// Title: And Then There Were Nine
// Author: Allagem
// Video: https://www.youtube.com/watch?v=RkTJhnbpRIg
// Source: https://sudokupad.app/bic4tofcye

// Rules encoded:
// - Outcast Sudoku: 9x9 grid using 9 of the digits 0-9; no repeats in any row,
//   column, or 3x3 box, and every row, column, and box shares the same 9-digit
//   set (one digit never appears).
// - Whisper Lounge (green lines): adjacent digits differ by at least 5.
// - Renban Library (pink lines): digits on each line form a non-repeating set
//   of consecutive digits in any order.
// - Nabner Ballroom (gold lines): no two digits on a line are equal or
//   consecutive.
// - Region Sum Kitchen (blue lines): 3x3 box borders divide each line in walk
//   order into segments with equal sums (re-entered boxes form separate
//   segments).
// - Parity Hall (red carpet along row 5 and column 5): adjacent digits have
//   opposite parity.
// Outside room labels and room background shading are decorative only.

const shape = new Shape('9x9', '0-9');

// Green lines in the Whisper Lounge (top-left 4x4)
const whispers = [
  ['R1C2', 'R1C1', 'R2C1', 'R2C2', 'R2C3'],
  ['R1C3', 'R1C4', 'R2C4', 'R3C4'],
  ['R3C3', 'R4C3', 'R4C4'],
  ['R4C2', 'R3C2', 'R3C1', 'R4C1'],
].map(cells => new Whisper(5, ...cells));

// Pink lines in the Renban Library (top-right 4x4)
const renbans = [
  ['R2C6', 'R1C6', 'R1C7'],
  ['R1C8', 'R2C8', 'R2C7'],
  ['R1C9', 'R2C9', 'R3C9'],
  ['R4C9', 'R4C8', 'R3C8', 'R3C7'],
  ['R3C6', 'R4C6', 'R4C7'],
].map(cells => new Renban(...cells));

// Nabner predicate over all pairs on each gold line: |a - b| >= 2 (neither equal nor consecutive).
const nabnerKey = PairX.fnToKey((a, b) => Math.abs(a - b) >= 2, shape);

// Gold lines in the Nabner Ballroom (bottom-left 4x4)
const nabners = [
  ['R6C1', 'R6C2', 'R6C3'],
  ['R6C4', 'R7C4', 'R7C3'],
  ['R7C1', 'R7C2', 'R8C2', 'R8C3', 'R8C4'],
  ['R8C1', 'R9C1', 'R9C2', 'R9C3', 'R9C4'],
].map(cells => new PairX(nabnerKey, 'Nabner', ...cells));

// Blue lines in the Region Sum Kitchen (bottom-right 4x4); walk order splits K1 into 3 segments (box 9, box 8, box 9).
const regionSumLines = [
  ['R6C6', 'R6C7', 'R6C8', 'R6C9'],
  ['R8C9', 'R7C9', 'R7C8', 'R7C7', 'R7C6', 'R8C6', 'R9C6', 'R9C7', 'R8C7', 'R8C8', 'R9C8', 'R9C9'],
].map(cells => new RegionSumLine(...cells));

// Red carpet in the Parity Hall: four bars crossing at R5C5 along row 5 and column 5.
const parityHall = [
  new Modular(2, 'R5C1', 'R5C2', 'R5C3', 'R5C4', 'R5C5', 'R5C6', 'R5C7', 'R5C8', 'R5C9'),
  new Modular(2, 'R1C5', 'R2C5', 'R3C5', 'R4C5', 'R5C5', 'R6C5', 'R7C5', 'R8C5', 'R9C5'),
];

return [
  shape,
  // Forces all 9-cell rows, columns, and boxes to hold the same 9-digit subset of 0-9.
  new RegionSameValues(),
  ...whispers,
  ...renbans,
  ...nabners,
  ...regionSumLines,
  ...parityHall,
];
