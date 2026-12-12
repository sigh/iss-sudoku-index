// Title: Short Fuse
// Author: gk122
// Video: https://www.youtube.com/watch?v=EQSaY63ag4M
// Source: https://sudokupad.app/lnrlwfygsp

// Rules: Normal 9x9 sudoku; green whispers lines (adjacent difference >= 5);
// purple renban lines (consecutive non-repeating sets).

// Green whispers lines (#4fae5c) from the drawn grid.
const whisperPaths = [
  ['R2C2', 'R1C2', 'R1C3', 'R2C4', 'R3C5', 'R3C6', 'R4C6', 'R5C6', 'R6C6', 'R7C6', 'R8C6', 'R9C7', 'R9C8', 'R8C8'],
  ['R8C2', 'R8C1'],
  ['R7C9', 'R8C9', 'R9C9'],
  ['R3C7', 'R2C8', 'R2C9', 'R1C9'],
  ['R6C9', 'R5C8', 'R5C7'],
  ['R5C1', 'R5C2'],
  ['R6C1', 'R6C2'],
];

// Purple renban lines (#c47be0, 60% opaque) from the drawn grid.
const renbanPaths = [
  ['R2C2', 'R2C3', 'R2C4'],
  ['R8C6', 'R8C7', 'R8C8'],
  ['R9C6', 'R8C5', 'R8C4'],
  ['R8C3', 'R7C3'],
  ['R3C3', 'R3C2'],
  ['R3C9', 'R4C9', 'R5C9'],
  ['R5C5', 'R6C5'],
  ['R6C8', 'R7C8'],
];

const whispers = whisperPaths.map((cells) => new Whisper(5, ...cells));
const renbans = renbanPaths.map((cells) => new Renban(...cells));

return [
  new Shape('9x9'),
  // Given digit from the drawn grid.
  new Given('R1C2', 1),
  ...whispers,
  ...renbans,
];
