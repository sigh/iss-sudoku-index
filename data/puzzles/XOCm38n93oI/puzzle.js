// Title: 1_Percent_Not_Sneaky
// Author: Nicolas Duhail
// Video: https://www.youtube.com/watch?v=XOCm38n93oI
// Source: https://sudokupad.app/ji3puvsw6c

// Rules encoded (none omitted):
// - Normal 9x9 sudoku rules.
// - Anti-knight: cells a knight's move apart cannot contain the same digit.
// - Pink lines (#f067f0): digits form a consecutive sequence in any order (Renban).
// - Green lines (#67f067): adjacent digits differ by at least 5 (Whisper(5)).
// - Killer cages: digits sum to the given total and do not repeat.
// The diagonal slash meets at R5C5 as two separate lines of different colors/rules.

// Drawn killer cages (all unique, all total 9).
const cages = [
  new Cage(9, 'R5C3', 'R5C4'),
  new Cage(9, 'R3C5', 'R4C5'),
  new Cage(9, 'R5C6', 'R5C7'),
  new Cage(9, 'R6C5', 'R7C5'),
  new Cage(9, 'R2C4', 'R2C5', 'R2C6'),
];

// Drawn green lines (#67f067) through cell centers; ring repeats R2C2 to close the wrap-around edge.
const whispers = [
  new Whisper(5, 'R5C5', 'R4C6', 'R3C7', 'R2C8'),
  new Whisper(5, 'R2C2', 'R2C3', 'R2C4', 'R3C4', 'R4C4', 'R4C3', 'R4C2', 'R3C2', 'R2C2'),
];

// Drawn pink lines (#f067f0) through cell centers; ring lists its 8 distinct cells once for set semantics.
const renbans = [
  new Renban('R8C2', 'R7C3', 'R6C4', 'R5C5'),
  new Renban('R6C6', 'R7C6', 'R8C6', 'R8C7', 'R8C8', 'R7C8', 'R6C8', 'R6C7'),
];

return [
  new Shape('9x9'),
  new AntiKnight(),
  ...cages,
  ...whispers,
  ...renbans,
];
