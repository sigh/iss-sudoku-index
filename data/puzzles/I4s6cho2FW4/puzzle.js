// Title: Fifteens
// Author: Bram Cohen
// Video: https://www.youtube.com/watch?v=I4s6cho2FW4
// Source: https://sudokupad.app/dm4scwn2fz

// Normal sudoku rules apply. Digits in a cage sum to 15 and do not repeat.
// Digits along a thermometer increase from the bulb. No omissions.

// Cage cells as drawn (all totals 15).
const cages = [
  ['R1C4', 'R2C4', 'R2C3', 'R3C3'],
  ['R6C8', 'R5C8', 'R5C9', 'R6C9'],
  ['R5C6', 'R6C6', 'R7C6', 'R5C7'],
  ['R8C6', 'R9C6', 'R9C5', 'R9C7'],
  ['R4C4', 'R4C5', 'R5C5', 'R4C6'],
  ['R2C7', 'R2C6', 'R1C6', 'R1C7'],
  ['R2C2', 'R3C2', 'R4C1', 'R4C2'],
  ['R8C2', 'R9C2', 'R9C3', 'R8C3'],
  ['R6C2', 'R7C2', 'R7C1', 'R6C1'],
  ['R7C4', 'R8C4', 'R9C4', 'R7C3'],
  ['R4C3', 'R5C1', 'R5C2', 'R5C3'],
  ['R8C7', 'R8C8', 'R7C8', 'R9C8'],
  ['R2C9', 'R3C8', 'R3C9', 'R4C8'],
];

return [
  new Shape('9x9'),
  ...cages.map(cells => new Cage(15, ...cells)),
  // Thermometer, bulb first (R5C6).
  new Thermo('R5C6', 'R6C6', 'R6C7'),
];
