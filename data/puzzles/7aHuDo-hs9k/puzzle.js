// Title: Christmas Card
// Author: Edd
// Video: https://www.youtube.com/watch?v=7aHuDo-hs9k
// Source: https://sudokupad.app/aij5mjw30u

// Rules encoded:
// - Normal 9x9 sudoku (standard 3x3 boxes, digits 1-9).
// - Green lines: adjacent digits differ by at least 5 (Whisper(5)).
// - Red lines: digits alternate in parity (Modular(2)).
// - Arrows: digits along each arrow sum to the digit in the shared circle at R8C5.
// - Black dot: one digit is double the other (no negative constraint stated).
// Omissions: none.

// Three drawn green strokes (#67f067); the second retraces to junction R7C4
// and the third joins R2C5 to R2C4, matching all 29 green edges.
const greenLines = [
  ['R5C3', 'R6C3', 'R7C3'],
  [
    'R2C5', 'R2C6', 'R2C7', 'R2C8', 'R3C8', 'R4C8', 'R5C8', 'R6C8', 'R7C8',
    'R7C7', 'R7C6', 'R7C5', 'R7C4',
    'R8C3', 'R9C2', 'R8C2', 'R7C2', 'R6C2', 'R5C2', 'R4C2', 'R3C3',
    'R2C4', 'R3C4', 'R4C4', 'R5C4', 'R6C4', 'R7C4',
  ],
  ['R2C5', 'R2C4'],
];

// Four drawn red strokes (#f66f).
const redLines = [
  ['R3C5', 'R3C6', 'R3C7'],
  ['R4C5', 'R4C6', 'R4C7'],
  ['R5C5', 'R5C6', 'R5C7'],
  ['R6C5', 'R6C6', 'R6C7'],
];

// Two grey arrows starting on the rim of the white circle overlay at R8C5.
const arrows = [
  ['R8C5', 'R8C6', 'R7C6'],
  ['R8C5', 'R8C4', 'R7C4'],
];

// Single black dot overlay on the border between R6C1 and R6C2.
const blackDots = [
  ['R6C1', 'R6C2'],
];

return [
  new Shape('9x9'),
  ...greenLines.map((cells) => new Whisper(5, ...cells)),
  ...redLines.map((cells) => new Modular(2, ...cells)),
  ...arrows.map((cells) => new Arrow(...cells)),
  ...blackDots.map((cells) => new BlackDot(...cells)),
];
