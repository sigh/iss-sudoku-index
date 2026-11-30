// Title: Sweet Sixteen 1983
// Author: Aad van de Wetering
// Video: https://www.youtube.com/watch?v=KaB7zvMpNQY
// Source: https://sudokupad.app/yt4p0nfbt2

// Rules: normal sudoku. On every line, the minimum difference between
// neighbouring digits is the line's length in cells (2, 3, 4 or 5), read as a
// threshold: every adjacent difference is at least L (Whisper).

const shape = new Shape('9x9');

// Drawn pink lines, cells in drawn order (R#C#); length = number of cells.
const lines = [
  ['R1C1', 'R1C2', 'R1C3', 'R1C4', 'R1C5'],
  ['R2C2', 'R2C3', 'R2C4', 'R2C5'],
  ['R3C3', 'R3C4', 'R3C5'],
  ['R4C4', 'R4C5'],
  ['R4C6', 'R5C6'],
  ['R6C5', 'R6C6'],
  ['R5C4', 'R6C4'],
  ['R5C1', 'R6C1', 'R7C1', 'R8C1', 'R9C1'],
  ['R5C2', 'R6C2', 'R7C2', 'R8C2'],
  ['R5C3', 'R6C3', 'R7C3'],
  ['R7C5', 'R7C6', 'R7C7'],
  ['R8C5', 'R8C6', 'R8C7', 'R8C8'],
  ['R9C5', 'R9C6', 'R9C7', 'R9C8', 'R9C9'],
  ['R5C7', 'R4C7', 'R3C7'],
  ['R5C8', 'R4C8', 'R3C8', 'R2C8'],
  ['R5C9', 'R4C9', 'R3C9', 'R2C9', 'R1C9'],
];

const lineRules = lines.map(cells => new Whisper(cells.length, ...cells));

return [
  shape,
  new Given('R1C1', 3), new Given('R1C6', 4), new Given('R2C2', 9),
  new Given('R3C6', 7), new Given('R6C1', 9), new Given('R6C3', 3),
  ...lineRules,
];
