// Title: Antiknight Killer
// Author: Mitchell Lee
// Video: https://www.youtube.com/watch?v=Zk4qNEDXFSw
// Source: https://cracking-the-cryptic.web.app/sudoku/JLm2pFd3JR

// Rules (from video rules panel):
// - Normal 9x9 sudoku rules apply.
// - Killer cages: digits in each cage sum to the top-left total and cannot
//   repeat (standard Killer Sudoku, as named in the title).
// - Anti-knight: cells separated by a chess knight's move cannot contain the
//   same digit.

// Eight drawn killer cages [total, ...cells].
const cages = [
  [20, 'R2C2', 'R2C3', 'R3C2', 'R3C3'],
  [15, 'R2C4', 'R2C5', 'R3C4', 'R3C5'],
  [15, 'R4C2', 'R4C3', 'R5C2', 'R5C3'],
  [10, 'R4C4', 'R4C5', 'R5C4', 'R5C5'],
  [18, 'R6C4', 'R6C5', 'R7C5'],
  [12, 'R6C7', 'R6C8', 'R6C9'],
  [12, 'R7C6', 'R8C6', 'R9C6'],
  [7, 'R7C9', 'R8C9'],
];

return [
  new Shape('9x9'),
  new Given('R7C7', 1),
  new AntiKnight(),
  ...cages.map(([total, ...cells]) => new Cage(total, ...cells)),
];
