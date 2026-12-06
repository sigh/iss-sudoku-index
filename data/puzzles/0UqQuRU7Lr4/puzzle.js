// Title: Blue Jay Way
// Author: The Guardian
// Video: https://www.youtube.com/watch?v=0UqQuRU7Lr4
// Source: https://sudokupad.app/zotq8hgmqt

// Normal sudoku rules. Dotted (killer) cages: digits do not repeat and sum to the total shown.
// The turquoise fill is decoration only.

// Cage totals and cells transcribed from the drawn `cages` array.
const cages = [
  [14, 'R1C1', 'R1C2', 'R1C3'],
  [15, 'R2C1', 'R2C2', 'R3C1'],
  [9, 'R2C3', 'R3C3'],
  [30, 'R1C4', 'R2C4', 'R3C2', 'R3C4', 'R4C2', 'R4C3', 'R4C4'],
  [36, 'R1C6', 'R2C6', 'R3C6', 'R3C8', 'R4C6', 'R4C7', 'R4C8'],
  [11, 'R2C7', 'R3C7'],
  [13, 'R1C7', 'R1C8', 'R1C9'],
  [12, 'R2C8', 'R2C9', 'R3C9'],
  [17, 'R1C5', 'R2C5', 'R3C5'],
  [21, 'R4C1', 'R5C1', 'R6C1'],
  [22, 'R4C5', 'R5C4', 'R5C5', 'R5C6', 'R6C5'],
  [22, 'R4C9', 'R5C9', 'R6C9'],
  [7, 'R5C7', 'R5C8'],
  [13, 'R5C2', 'R5C3'],
  [32, 'R6C2', 'R6C3', 'R6C4', 'R7C2', 'R7C4', 'R8C4', 'R9C4'],
  [17, 'R7C3', 'R8C3'],
  [9, 'R7C1', 'R8C1', 'R8C2'],
  [15, 'R9C1', 'R9C2', 'R9C3'],
  [14, 'R7C5', 'R8C5', 'R9C5'],
  [36, 'R6C6', 'R6C7', 'R6C8', 'R7C6', 'R7C8', 'R8C6', 'R9C6'],
  [11, 'R7C7', 'R8C7'],
  [21, 'R7C9', 'R8C8', 'R8C9'],
  [8, 'R9C7', 'R9C8', 'R9C9'],
];

return [
  new Shape('9x9'),
  ...cages.map(([sum, ...cells]) => new Cage(sum, ...cells)),
];
