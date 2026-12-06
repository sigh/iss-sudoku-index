// Title: Renban Lies
// Author: Marty Sears and Calvinball
// Video: https://www.youtube.com/watch?v=uBpUu2m1tIo
// Source: https://sudokupad.app/oyivz93k1k

// Rules encoded:
//  - Normal sudoku on the printed digits (the 9x9 grid cells).
//  - Every row, column and 3x3 box holds exactly one liar cell, whose value
//    differs from its digit; every other cell's value equals its digit.
//  - The nine liar digits are all different, and the nine liar values are all
//    different.
//  - Pink lines: the VALUES form a non-repeating consecutive set.
//  - Black dot: values in ratio 2:1. White dot: values consecutive.
//    X: values sum to 10.
// The DIGIT / VALUE note columns and the arrows on the right are solving aids
// and are not encoded.

const shape = new Shape('9x9');
const graph = cellGraph('9x9');

// Per-cell auxiliary cells: the value, and a liar flag (1 = honest, 2 = liar).
const value = graph.makeOverlay('VV');
const liar = graph.makeOverlay('VL');
// Per-row liar digit and liar value (each row has exactly one liar); the
// "all different" rules on liar digits and values are AllDifferent over these.
const liarDigits = new Var('D', 'liar digit by row', 9);
const liarValues = new Var('R', 'liar value by row', 9);

const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const allCells = graph.cells();
const parse = parseCellId;

// Each cell is honest (value = digit) or a liar (value != digit, and the
// digit and value are the liar digit / value recorded for its row).
const cellRule = allCells.map(cell => {
  const row = parse(cell).row;
  return new Or([
    new And([new Given(liar.at(cell), 1), new SameValues(2, cell, value.at(cell))]),
    new And([
      new Given(liar.at(cell), 2),
      new AllDifferent(cell, value.at(cell)),
      new SameValues(2, cell, 'VD' + row),
      new SameValues(2, value.at(cell), 'VR' + row),
    ]),
  ]);
});

// With flags in {1, 2}, a house of nine cells totals 10 iff exactly one is a liar.
const houses = [
  ...rows.map(r => rows.map(c => makeCellId(r, c))),
  ...rows.map(c => rows.map(r => makeCellId(r, c))),
  ...[0, 3, 6].flatMap(br => [0, 3, 6].map(bc =>
    [0, 1, 2].flatMap(dr => [0, 1, 2].map(dc => makeCellId(br + dr + 1, bc + dc + 1))))),
];
const oneLiarPerHouse = houses.map(h => new Sum(10, ...liar.at(h)));

// Pink lines, as drawn (lines are all in cell lists; the closed ring needs no repeat).
const renbanLines = [
  ['R8C3', 'R8C2', 'R8C1', 'R9C2', 'R9C3'],
  ['R8C6', 'R8C5', 'R9C4', 'R9C5', 'R9C6'],
  ['R8C9', 'R8C8', 'R8C7', 'R9C8', 'R9C9'],
  ['R7C5', 'R7C6', 'R7C7', 'R7C8'],
  ['R1C4', 'R2C4', 'R3C4', 'R4C4'],
  ['R4C7', 'R4C6', 'R4C5', 'R5C5', 'R5C6', 'R6C6'],
  ['R5C7', 'R6C7', 'R6C8'],
  ['R3C9', 'R2C9', 'R1C9'],
  ['R7C2', 'R6C2', 'R5C2', 'R5C1'],
  ['R3C1', 'R4C2'],
  ['R6C3', 'R7C4', 'R6C5', 'R5C4'],
];
const renbans = renbanLines.map(line => new Renban(...value.at(line)));

// Edge marks as drawn between cell pairs.
const consecutiveKey = Pair.fnToKey((a, b) => Math.abs(a - b) === 1, shape);
const doubleKey = Pair.fnToKey((a, b) => a === 2 * b || b === 2 * a, shape);
const sumTenKey = Pair.fnToKey((a, b) => a + b === 10, shape);
const whiteDots = [['R3C3', 'R3C4'], ['R2C5', 'R3C5'], ['R4C6', 'R5C6'], ['R8C5', 'R9C5'], ['R8C6', 'R9C6']];
const blackDots = [['R8C8', 'R9C8'], ['R8C9', 'R9C9'], ['R6C8', 'R6C9'], ['R6C6', 'R7C6']];
const xMarks = [['R8C2', 'R9C2'], ['R8C3', 'R9C3'], ['R7C1', 'R7C2'], ['R7C2', 'R7C3'], ['R5C4', 'R6C4']];
const marks = [
  ...whiteDots.map(p => new Pair(consecutiveKey, 'white dot', ...value.at(p))),
  ...blackDots.map(p => new Pair(doubleKey, 'black dot', ...value.at(p))),
  ...xMarks.map(p => new Pair(sumTenKey, 'X', ...value.at(p))),
];

return [
  shape,
  value.toVar('cell value'),
  liar.toVar('liar flag'),
  liarDigits,
  liarValues,
  new AllDifferent(...rows.map(r => 'VD' + r)),
  new AllDifferent(...rows.map(r => 'VR' + r)),
  ...cellRule,
  ...oneLiarPerHouse,
  ...renbans,
  ...marks,
];
