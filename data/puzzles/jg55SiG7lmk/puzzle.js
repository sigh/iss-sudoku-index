// Title: A Little Sandwich
// Author: Edward
// Video: https://www.youtube.com/watch?v=jg55SiG7lmk
// Source: https://sudokupad.app/w61atpjn5p

// Rules encoded: normal Sudoku; slow thermometers (digits non-decreasing away
// from the bulb); renban line; white dots (consecutive) and black dots (2:1),
// not all dots given, so no negative constraint; each outside number is both the
// sum of the indicated diagonal and the sum between the 1 and 9 of its
// row/column. Nothing omitted.
const shape = new Shape('9x9');
const geometry = cellGeometry('9x9');
const graph = cellGraph('9x9');
const at = makeCellId;

// Slow thermometer: each step a <= b. Bulbs are R7C7 and R7C6.
const slowKey = Pair.fnToKey((a, b) => a <= b, shape);
const slowThermos = [
  ['R7C7', 'R6C8', 'R5C8', 'R4C8', 'R3C7', 'R3C6', 'R3C5', 'R3C4'],
  ['R7C6', 'R7C5', 'R7C4', 'R7C3', 'R6C2', 'R5C2', 'R4C2', 'R3C3'],
].map(cells => new Pair(slowKey, 'slow thermo', ...cells));

const renban = new Renban('R5C3', 'R5C4', 'R5C5', 'R5C6', 'R5C7');

const whiteDots = [
  ['R3C3', 'R3C4'], ['R4C4', 'R4C5'], ['R3C6', 'R3C7'],
  ['R3C7', 'R4C7'], ['R5C7', 'R5C8'], ['R4C3', 'R5C3'],
].map(([a, b]) => new WhiteDot(a, b));
const blackDots = [
  ['R4C3', 'R4C4'], ['R4C6', 'R5C6'],
].map(([a, b]) => new BlackDot(a, b));

// Each outside number: [value, diagonal cells, sandwich row or column cells].
// Clues on the right side/top-right are read from their drawn arrow direction.
const rowCells = r => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(c => at(r, c));
const colCells = c => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(r => at(r, c));
const clues = [
  [6, ['R3C9', 'R2C8', 'R1C7'], rowCells(4)],
  [30, ['R4C1', 'R5C2', 'R6C3', 'R7C4', 'R8C5', 'R9C6'], rowCells(3)],
  [16, ['R7C1', 'R8C2', 'R9C3'], rowCells(6)],
  [25, ['R6C9', 'R5C8', 'R4C7', 'R3C6', 'R2C5', 'R1C4'], rowCells(7)],
  [8, ['R1C9'], colCells(8)],
];
const diagonals = clues.map(([v, cells]) => cells.length === 1
  ? new Sum(v, ...cells)
  : LittleKiller.fromCells(v, cells, geometry));
const sandwiches = clues.map(([v, , line]) => Sandwich.fromCells(v, line, geometry));

return [shape, ...slowThermos, renban, ...whiteDots, ...blackDots,
  ...diagonals, ...sandwiches];
