// Title: On The Way To Organize The Warehouse
// Author: lgastako
// Video: https://www.youtube.com/watch?v=NHtd2tPfNW4
// Source: https://sudokupad.app/0w58mhra60

// Normal sudoku rules apply. Killer cages forbid repeats and sum to the
// printed total. Digits in cells joined by a white dot are consecutive.

return [
  new Shape('9x9'),

  // Cages and totals from the drawn cage array.
  new Cage(8, 'R1C1', 'R1C2', 'R2C1'),
  new Cage(13, 'R2C2', 'R3C1', 'R3C2'),
  new Cage(16, 'R2C3', 'R3C3'),
  new Cage(8, 'R1C7', 'R1C8', 'R2C8'),
  new Cage(13, 'R2C7', 'R3C7', 'R3C8'),
  new Cage(15, 'R1C9', 'R2C9'),
  new Cage(15, 'R1C5', 'R1C6'),
  new Cage(6, 'R2C4', 'R3C4', 'R3C5'),
  new Cage(20, 'R2C5', 'R2C6', 'R3C6'),
  new Cage(15, 'R7C4', 'R7C5'),
  new Cage(7, 'R7C6', 'R8C5', 'R8C6'),
  new Cage(17, 'R9C4', 'R9C5', 'R9C6'),
  new Cage(21, 'R8C2', 'R9C1', 'R9C2'),
  new Cage(16, 'R7C1', 'R7C2', 'R8C1'),
  new Cage(6, 'R8C3', 'R9C3'),
  new Cage(17, 'R7C7', 'R7C8', 'R8C7'),
  new Cage(17, 'R8C8', 'R9C7', 'R9C8'),
  new Cage(7, 'R7C9', 'R8C9'),
  new Cage(16, 'R5C2', 'R6C2', 'R6C3'),
  new Cage(9, 'R4C2', 'R4C3', 'R5C3'),
  new Cage(16, 'R4C7', 'R4C8', 'R5C7'),
  new Cage(19, 'R5C8', 'R6C7', 'R6C8'),
  new Cage(14, 'R4C4', 'R4C5', 'R5C4'),
  new Cage(15, 'R4C6', 'R5C5', 'R5C6'),
  new Cage(7, 'R6C5', 'R6C6'),

  // White dots from the three drawn white edge overlays.
  new WhiteDot('R5C6', 'R6C6'),
  new WhiteDot('R5C9', 'R6C9'),
  new WhiteDot('R4C3', 'R5C3'),
];
