// Title: Out of Nowhere
// Author: James Sinclair
// Video: https://www.youtube.com/watch?v=Kej8NCBtbaU
// Source: https://beta.sudokupad.app/james-sinclair/out-of-nowhere

// Rules encoded: normal sudoku (Shape('9x9')); killer cages (distinct digits,
// sum = printed total); arrows (arm digits sum to the bulb digit, repeats
// allowed); cells with a shaded square are even.
// "As you place digits, more clues may appear" describes fog-of-war reveal of
// clues that are all listed below; it adds no rule and nothing is omitted.

return [
  new Shape('9x9'),

  // Cages: total first, then cells (drawn cage totals).
  new Cage(30, 'R8C1', 'R8C2', 'R8C3', 'R8C4'),
  new Cage(10, 'R1C8', 'R2C8', 'R3C8', 'R4C8'),
  new Cage(10, 'R9C7', 'R9C8'),
  new Cage(12, 'R3C1', 'R3C2'),

  // Arrows: bulb (white circle) first, then the shaft cells.
  new Arrow('R4C4', 'R5C5', 'R6C6', 'R7C7', 'R8C8'),
  new Arrow('R1C7', 'R2C6', 'R3C6', 'R3C5'),
  new Arrow('R9C4', 'R8C5', 'R7C4'),
  new Arrow('R5C9', 'R6C9', 'R7C9'),
  new Arrow('R5C1', 'R6C1', 'R6C2'),
  new Arrow('R3C3', 'R4C3', 'R4C2'),
  new Arrow('R1C3', 'R1C4', 'R2C4'),

  // Shaded squares: even digits.
  ...['R8C6', 'R9C9', 'R5C8', 'R5C2'].map((c) => new Given(c, 2, 4, 6, 8)),
];
