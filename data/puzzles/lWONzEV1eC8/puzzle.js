// Title: Intoxicated Sudoku II
// Author: Eric Bader
// Video: https://www.youtube.com/watch?v=lWONzEV1eC8
// Source: https://sudokupad.app/8jw0ajjwhi

// Rules encoded:
// - Each 3x3 box is sober or intoxicated (unknown, one flag per box).
// - Cages in a sober box sum their digits. Cages in an intoxicated box sum
//   drunken values: digits 1-3 count 0, 4-6 count 5, 7-9 count 10.
// - Green line (German Whispers): adjacent digits differ by at least 5; a box
//   containing a green line is sober.
// - Pink line (Renban): digits consecutive in any order, no repeats.
// Every cage lies inside a single box.

const BOXES = 9;
const SOBER = 1, DRUNK = 2;   // values of a box flag

// Box flags: flag i (1-9, row-major box order) holds SOBER or DRUNK.
const flags = new Var('F', 'Box flag', BOXES);
const boxOf = id => {
  const { row, col } = parseCellId(id);
  return 3 * Math.floor((row - 1) / 3) + Math.floor((col - 1) / 3) + 1;
};

// Drunken class of a digit: 1 for digits 1-3 (value 0), 2 for 4-6 (value 5), 3 for 7-9 (value 10).
// A drunken value is 5 * (class - 1).
const classKey = Pair.fnToKey((digit, cls) => cls === Math.ceil(digit / 3), 9);

// Cages as printed (R,C cell lists, total).
const cages = [
  [['R4C1', 'R4C2', 'R4C3'], 15],
  [['R4C4', 'R5C4', 'R6C4'], 15],
  [['R4C7', 'R4C8', 'R4C9'], 15],
  [['R7C5', 'R8C5', 'R9C5'], 15],
  [['R8C8', 'R8C9', 'R9C8', 'R9C9'], 30],
  [['R7C1', 'R7C2', 'R7C3', 'R8C3'], 10],
  [['R7C7', 'R7C8', 'R7C9'], 10],
  [['R6C7', 'R6C8', 'R6C9'], 15],
  [['R8C1', 'R8C2', 'R9C2'], 15],
  [['R8C4', 'R9C4'], 10],
  [['R5C3', 'R6C3'], 15],
  [['R2C4', 'R3C4'], 5],
  [['R1C7', 'R1C8', 'R1C9', 'R2C9', 'R3C9'], 15],
  [['R3C7', 'R3C8'], 15],
  [['R1C1', 'R1C2', 'R2C1', 'R2C2'], 10],
  [['R3C1', 'R3C2', 'R3C3'], 20],
  [['R1C5', 'R1C6', 'R2C5', 'R3C5'], 20],
  [['R5C2', 'R6C2'], 10],
  [['R5C7', 'R5C8'], 10],
];

// One class overlay cell per cage cell, in cage order.
const classCells = new Var('K', 'Drunken class', cages.reduce((n, [cells]) => n + cells.length, 0));
let next = 1;
const cageConstraints = cages.flatMap(([cells, total]) => {
  const cls = cells.map(() => classCells.cell(next++));
  const flag = flags.cell(boxOf(cells[0]));
  return [
    ...cells.map((cell, i) => new Pair(classKey, 'drunken class', cell, cls[i])),
    new Or([
      new And([new Given(flag, SOBER), new Cage(total, ...cells)]),
      // sum of 5*(class-1) = total  <=>  sum of classes = total/5 + cell count
      new And([new Given(flag, DRUNK), new Sum(total / 5 + cells.length, ...cls)]),
    ]),
  ];
});

const greenLines = [
  ['R4C4', 'R5C4', 'R6C4'],
  ['R5C5', 'R4C6', 'R5C6'],
  ['R8C7', 'R8C8'],
];
const whispers = greenLines.map(line => new Whisper(5, ...line));

const renbans = [
  ['R3C7', 'R2C8', 'R1C9'],
  ['R6C1', 'R5C2', 'R4C3'],
  ['R8C4', 'R7C5', 'R6C6'],
  ['R1C8', 'R2C7'],
].map(line => new Renban(...line));

// Boxes holding a green line are sober.
const soberBoxes = [...new Set(greenLines.flat().map(boxOf))];

return [
  new Shape('9x9'),
  new Given('R3C8', 9),
  new Given('R4C5', 5),
  new Given('R9C3', 9),
  flags,
  classCells,
  ...soberBoxes.map(b => new Given(flags.cell(b), SOBER)),
  ...cageConstraints,
  ...whispers,
  ...renbans,
];
