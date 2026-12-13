// Title: When All Else Fails
// Author: PhyDraLey
// Video: https://www.youtube.com/watch?v=jtrhahQlgQE
// Source: https://sudokupad.app/yva5yqfaam

// Rules encoded: normal 9x9 Sudoku, 5 thermometers (increasing from bulb to
// tip), 3 German whisper lines (adjacent difference >= 5), and 1 region sum
// line (equal sums per 3x3 box segment).
//
// Omitted: the procedural "When all else fails" fallback rule ("If it is
// impossible to place any digits, place a 3 in the top-most row that does not
// contain a 3, in the left-most cell that could contain a 3") and its
// accompanying non-bifurcation note, which depend on the state of a deductive
// solve rather than a static grid predicate.

// Drawn grey thermometer lines and bulbs, ordered bulb to tip
// (R3C7-R3C6 is reversed from its tip-first drawn waypoint order).
const thermos = [
  ['R2C4', 'R3C4', 'R4C4', 'R4C3', 'R5C3'],
  ['R7C7', 'R6C7', 'R6C6'],
  ['R4C8', 'R5C9'],
  ['R3C7', 'R3C6'],
  ['R1C1', 'R1C2', 'R1C3', 'R2C3', 'R3C3', 'R3C2'],
].map((cells) => new Thermo(...cells));

// Drawn green German whisper lines.
const whispers = [
  ['R9C1', 'R8C1', 'R7C1', 'R6C1', 'R6C2'],
  ['R2C6', 'R3C6', 'R4C5', 'R5C6'],
  ['R6C5', 'R7C6', 'R8C7'],
].map((cells) => new Whisper(5, ...cells));

// Drawn blue region sum line across boxes 3, 6, and 5.
const regionSumLines = [
  new RegionSumLine('R2C7', 'R3C8', 'R4C7', 'R5C7', 'R4C6', 'R5C5'),
];

return [
  new Shape('9x9'),
  ...thermos,
  ...whispers,
  ...regionSumLines,
];
