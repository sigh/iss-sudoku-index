// Title: False Teeth
// Author: Thenonymous
// Video: https://www.youtube.com/watch?v=wSaMoLQx99Q
// Source: https://sudokupad.app/cq3gs8xlbi

// Rules:
// - Normal 9x9 sudoku (standard 3x3 boxes).
// - Arrows: digits along an arrow sum to the digit in its bulb.
// - Killer cages: digits in a cage do not repeat and sum to the number in the
//   top-left corner (if given).

// Drawn killer cages (7 totalled cages and 1 untotalled cage).
const cages = [
  new Cage(25, 'R3C3', 'R3C4', 'R4C3', 'R4C4'),
  new Cage(13, 'R5C1', 'R6C1', 'R7C1'),
  new Cage(12, 'R1C5', 'R1C6', 'R1C7'),
  new Cage(9, 'R9C5', 'R9C6', 'R9C7'),
  new Cage(11, 'R5C9', 'R6C9', 'R7C9'),
  new Cage(21, 'R8C8', 'R8C9', 'R9C8', 'R9C9'),
  new Cage(18, 'R2C4', 'R2C5', 'R3C5'),
  new Cage(0, 'R4C2', 'R5C2', 'R5C3'),
];

// Drawn arrows (circle bulb followed by 3-cell arm).
const arrows = [
  new Arrow('R6C2', 'R7C3', 'R8C3', 'R9C3'),
  new Arrow('R6C5', 'R7C4', 'R8C4', 'R9C4'),
  new Arrow('R5C6', 'R4C7', 'R4C8', 'R4C9'),
  new Arrow('R2C6', 'R3C7', 'R3C8', 'R3C9'),
];

return [
  new Shape('9x9'),
  ...cages,
  ...arrows,
];
