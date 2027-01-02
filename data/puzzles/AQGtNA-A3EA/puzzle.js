// Title: Diagonal Thermos
// Author: Aad van de Wetering
// Video: https://www.youtube.com/watch?v=AQGtNA-A3EA
// Source: https://sudokupad.app/lc4wue8ez1

// Rules encoded:
// - Normal 9x9 sudoku with standard 3x3 boxes (Shape default).
// - Digits along each of the 4 diagonal thermometers strictly increase from bulb to tip (R5C5).
// - Cells separated by a chess knight's move cannot contain the same digit (AntiKnight).
// Thermometer colours (#cccf, #64c174, #878dd6, #be2d2d) are visual only; no diagonal uniqueness rule is stated.

// Givens from the 9x9 cell grid.
const givens = [
  new Given('R2C4', 4),
  new Given('R2C6', 9),
  new Given('R4C5', 7),
  new Given('R6C1', 9),
  new Given('R6C9', 4),
];

// Four diagonal lines meeting at R5C5, each ordered from its circular bulb underlay to the tip.
const thermos = [
  new Thermo('R1C1', 'R2C2', 'R3C3', 'R4C4', 'R5C5'),
  new Thermo('R9C1', 'R8C2', 'R7C3', 'R6C4', 'R5C5'),
  new Thermo('R9C9', 'R8C8', 'R7C7', 'R6C6', 'R5C5'),
  new Thermo('R1C9', 'R2C8', 'R3C7', 'R4C6', 'R5C5'),
];

return [
  new Shape('9x9'),
  new AntiKnight(),
  ...givens,
  ...thermos,
];
