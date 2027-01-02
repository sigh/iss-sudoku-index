// Title: A BIG, SKY-SCRAPING SANDWICH!
// Author: Edward
// Video: https://www.youtube.com/watch?v=9vVoT48RORQ
// Source: https://sudokupad.app/7jyq1d42um

// Rules encoded:
// - Normal 9x9 sudoku rules (no negative constraints).
// - Slow thermos: digits stay the same or increase moving away from the bulb.
// - Renban line: digits on the pink line form a non-repeating set of consecutive digits.
// - Kropki dots: white dots mark consecutive pairs, black dots mark 2:1 ratio pairs; not all dots are given.
// - Sky Scraping Sandwich Sums: each outside clue gives both the Sandwich sum
//   (sum between 1 and 9) and the Skyscraper visibility count from that side.
//   The three outside clues are each duplicated identically at the same coordinate
//   in the source overlays; each unique clue is encoded once as both Sandwich and Skyscraper.
// Omissions: none.

const shape = new Shape('9x9');

// Pair predicate for non-decreasing steps (a <= b) from bulb to tip along each slow thermo.
const nonDecreasingKey = Pair.fnToKey((a, b) => a <= b, shape);

// Drawn grey slow thermos (#cccf) with bulb underlays at the first cell of each line.
const slowThermos = [
  ['R4C2', 'R3C2', 'R2C3', 'R2C4'],
  ['R2C5', 'R2C6', 'R2C7', 'R3C8', 'R4C8'],
  ['R5C8', 'R6C8', 'R7C8', 'R8C7', 'R8C6', 'R8C5'],
  ['R8C4', 'R8C3', 'R7C2', 'R6C2', 'R5C2'],
].map(cells => new Pair(nonDecreasingKey, 'SlowThermo', ...cells));

// Drawn pink renban line (#f067f0ff).
const renban = new Renban('R4C2', 'R5C3', 'R5C4', 'R5C5', 'R5C6', 'R5C7', 'R4C8');

// Drawn white Kropki dot overlays (#FFFFFF fill, #000000 border).
const whiteDots = [
  ['R4C7', 'R4C8'],
  ['R3C6', 'R4C6'],
  ['R4C2', 'R4C3'],
  ['R2C3', 'R3C3'],
  ['R7C2', 'R7C3'],
  ['R3C8', 'R4C8'],
  ['R4C5', 'R5C5'],
  ['R5C4', 'R6C4'],
  ['R5C6', 'R6C6'],
].map(([a, b]) => new WhiteDot(a, b));

// Drawn black Kropki dot overlays (#000000 fill).
const blackDots = [
  ['R6C7', 'R6C8'],
  ['R6C4', 'R7C4'],
].map(([a, b]) => new BlackDot(a, b));

// Drawn outside clue overlays (top C5 = 8, left R3 = 4, left R7 = 4).
const geometry = cellGeometry(shape);
const outsideClues = [
  [8, Array.from({ length: 9 }, (_, i) => makeCellId(i + 1, 5))],
  [4, Array.from({ length: 9 }, (_, i) => makeCellId(3, i + 1))],
  [4, Array.from({ length: 9 }, (_, i) => makeCellId(7, i + 1))],
].flatMap(([value, cells]) => [
  Sandwich.fromCells(value, cells, geometry),
  Skyscraper.fromCells(value, cells, geometry),
]);

return [
  shape,
  ...slowThermos,
  renban,
  ...whiteDots,
  ...blackDots,
  ...outsideClues,
];
