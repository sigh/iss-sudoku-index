// Title: Nocked
// Author: Sotehr
// Video: https://www.youtube.com/watch?v=ZlbhJ6HlHUU
// Source: https://sudokupad.app/ophfxheq32

// Normal sudoku rules apply (no givens).
// Digits along an arrow sum to the digit in its circle; digits may repeat on an arrow
// if other rules allow -> one Arrow(circle, ...arm) per arrow.
// Cells below were read from the drawn arrow polylines: the first cell is the circle,
// the rest follow the stroke (including diagonal steps).
const arrows = [
  ['R4C6', 'R3C6', 'R3C5', 'R3C4', 'R2C3'],
  ['R2C8', 'R1C8', 'R1C9'],
  ['R7C8', 'R6C9', 'R5C9', 'R4C8', 'R3C9'],
  ['R8C7', 'R8C6', 'R7C5'],
  ['R5C4', 'R6C4', 'R6C3', 'R6C2', 'R5C2'],
  ['R8C1', 'R9C2', 'R8C3', 'R8C4', 'R9C4'],
];

return [
  new Shape('9x9'),
  ...arrows.map(a => new Arrow(...a)),
];
