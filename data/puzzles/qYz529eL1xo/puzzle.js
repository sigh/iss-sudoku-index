// Title: Dots and Darts
// Author: gk122
// Video: https://www.youtube.com/watch?v=qYz529eL1xo
// Source: https://sudokupad.app/z2uo0d5k4r

// Rules encoded: normal sudoku; digits along an arrow sum to the digit in its
// circle; white dot = consecutive digits; black dot = one digit double the other.
// Only the drawn dots constrain (no "all dots given" clause). Nothing omitted.

// Arrows: bulb first, then arm cells; drawn from the arrow lines and circles.
const arrows = [
  ['R6C4', 'R5C4', 'R4C4'],
  ['R6C5', 'R5C5', 'R4C5'],
  ['R6C6', 'R5C6', 'R4C6', 'R3C7'],
  ['R1C8', 'R1C7', 'R2C7', 'R3C8'],
  ['R9C7', 'R8C7', 'R7C7'],
  ['R5C1', 'R5C2', 'R5C3'],
  ['R9C1', 'R9C2', 'R8C2', 'R7C2'],
  ['R1C3', 'R2C3', 'R2C2'],
  ['R8C5', 'R7C5', 'R8C4'],
];

// Dots: drawn on cell-pair edges.
const white = [['R4C8', 'R4C9'], ['R5C7', 'R6C7'], ['R1C4', 'R2C4']];
const black = [['R3C7', 'R3C8'], ['R7C9', 'R8C9'], ['R6C2', 'R6C3'], ['R4C6', 'R4C7'], ['R8C4', 'R9C4']];

return [
  new Shape('9x9'),
  ...arrows.map(a => new Arrow(...a)),
  ...white.map(p => new WhiteDot(...p)),
  ...black.map(p => new BlackDot(...p)),
];
