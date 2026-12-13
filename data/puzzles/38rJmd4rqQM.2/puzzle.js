// Title: 200K Sudoku
// Author: Joke van Veenendaal
// Video: https://www.youtube.com/watch?v=38rJmd4rqQM
// Source: https://cracking-the-cryptic.web.app/sudoku/fdpFdDthm2

// Rules (from video rules panel):
// - Normal 9x9 Sudoku rules apply.
// - Cells containing O, T, F, S, E, or N hold a digit whose English name
//   starts with that letter (O=1, T=2/3, F=4/5, S=6/7, E=8, N=9); F does not
//   appear in the grid, and all other printed message letters plus '&' are
//   decorative.
// - Purple-shaded heart cells hold odd digits (1, 3, 5, 7, 9).

// 19 initial-letter clue cells (O, T, S, E, N) from the drawn grid message
// (matching the 19 corner overlays in the companion Numbers version).
const LETTER_CELLS = {
  O: ['R3C6', 'R5C3', 'R7C2', 'R9C4'],
  T: ['R2C7', 'R3C4', 'R5C1', 'R7C7'],
  S: ['R5C5', 'R6C4', 'R6C7', 'R7C8', 'R9C1'],
  E: ['R4C7'],
  N: ['R1C8', 'R4C4', 'R5C7', 'R7C3', 'R9C5'],
};

const LETTER_DIGITS = {
  O: [1],
  T: [2, 3],
  S: [6, 7],
  E: [8],
  N: [9],
};

// 17 purple-shaded (#D23BE7) heart cells from the drawn grid.
const ODD_CELLS = [
  'R2C3', 'R2C4', 'R2C6', 'R2C7',
  'R3C2', 'R3C5', 'R3C8',
  'R4C2', 'R4C5', 'R4C8',
  'R5C2', 'R5C8',
  'R6C3', 'R6C7',
  'R7C4', 'R7C6',
  'R8C5',
];

const letterClues = Object.entries(LETTER_CELLS).flatMap(
  ([letter, cells]) => cells.map((cell) => new Given(cell, ...LETTER_DIGITS[letter])),
);

const oddClues = ODD_CELLS.map((cell) => new Given(cell, 1, 3, 5, 7, 9));

return [
  new Shape('9x9'),
  ...letterClues,
  ...oddClues,
];
