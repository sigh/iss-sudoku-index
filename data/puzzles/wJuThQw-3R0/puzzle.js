// Title: Diamond Sudoku
// Author: Bastien Vial-Jaime
// Video: https://www.youtube.com/watch?v=wJuThQw-3R0
// Source: https://cracking-the-cryptic.web.app/sudoku/rm6btddMTD

// Rules (from the video's on-screen rules panel):
// 1. Normal 9x9 sudoku rules apply.
// 2. All digits located on the same side of the diamond must be different.
// 3. The digits are the same (as a set) for all four sides of the diamond.
// Each side spans 4 cells from vertex center to vertex center (inclusive): the
// drawn grey diamond places its vertices at the centers of R2C5, R5C2, R8C5,
// and R5C8, and excluding corners is ruled out by hand arithmetic (box 4 forces
// 1 into R4C3/R6C3 and box 6 forces 3 into R4C7/R6C7, while R3C1=1 would then
// force both R3C4 and R3C6 to be 3).

// 20 givens from the 9x9 source grid.
const givens = [
  ['R1C2', 9], ['R1C5', 6], ['R1C7', 7],
  ['R2C2', 7], ['R2C8', 3], ['R2C9', 4],
  ['R3C1', 1],
  ['R4C5', 4],
  ['R5C1', 4], ['R5C3', 6], ['R5C7', 8], ['R5C9', 2],
  ['R6C5', 8],
  ['R7C9', 3],
  ['R8C1', 2], ['R8C2', 1], ['R8C8', 5],
  ['R9C3', 5], ['R9C5', 2], ['R9C8', 9],
];

// Four 4-cell sides of the closed grey diamond line (vertices shared by adjacent sides).
const diamondSides = [
  ['R2C5', 'R3C4', 'R4C3', 'R5C2'],
  ['R5C2', 'R6C3', 'R7C4', 'R8C5'],
  ['R8C5', 'R7C6', 'R6C7', 'R5C8'],
  ['R5C8', 'R4C7', 'R3C6', 'R2C5'],
];

return [
  new Shape('9x9'),
  ...givens.map(([cell, value]) => new Given(cell, value)),
  ...diamondSides.map((side) => new AllDifferent(...side)),
  new SameValues(diamondSides.length, ...diamondSides.flat()),
];
