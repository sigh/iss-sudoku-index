// Title: King Football
// Author: Aad van de Wetering
// Video: https://www.youtube.com/watch?v=FLU6dpH5IuU
// Source: https://sudokupad.app/v642bbrgvp

// Rules: normal 9x9 sudoku with anti-king. Adjacent digits differ by at least
// 5 along the green inner octagon, at least 3 along the pink outer octagon,
// and at least 2 along each of the 8 blue intermediate lines connecting their
// vertices. No omissions.

// Given digits from the 9x9 grid.
const givens = [
  ['R1C5', 8],
  ['R4C4', 1], ['R4C6', 9],
  ['R5C1', 2], ['R5C9', 4],
  ['R6C4', 4], ['R6C6', 2],
  ['R9C5', 9],
];

// Closed spring-green inner octagon (#67f067); repeat R3C4 to close the loop.
const innerOctagon = [
  'R3C4', 'R3C5', 'R3C6', 'R4C7', 'R5C7', 'R6C7',
  'R7C6', 'R7C5', 'R7C4', 'R6C3', 'R5C3', 'R4C3',
  'R3C4',
];

// Closed orchid outer octagon (#f067c9); repeat R1C3 to close the loop.
const outerOctagon = [
  'R1C3', 'R1C4', 'R1C5', 'R1C6', 'R1C7', 'R2C8',
  'R3C9', 'R4C9', 'R5C9', 'R6C9', 'R7C9', 'R8C8',
  'R9C7', 'R9C6', 'R9C5', 'R9C4', 'R9C3', 'R8C2',
  'R7C1', 'R6C1', 'R5C1', 'R4C1', 'R3C1', 'R2C2',
  'R1C3',
];

// Eight royal-blue connectors (#226be7) joining outer and inner vertices.
const intermediateLines = [
  ['R1C3', 'R2C3', 'R3C4'],
  ['R3C1', 'R3C2', 'R4C3'],
  ['R1C7', 'R2C7', 'R3C6'],
  ['R3C9', 'R3C8', 'R4C7'],
  ['R6C3', 'R7C2', 'R7C1'],
  ['R7C4', 'R8C3', 'R9C3'],
  ['R7C6', 'R8C7', 'R9C7'],
  ['R6C7', 'R7C8', 'R7C9'],
];

return [
  new Shape('9x9'),
  new AntiKing(),
  ...givens.map(([cell, value]) => new Given(cell, value)),
  new Whisper(5, ...innerOctagon),
  new Whisper(3, ...outerOctagon),
  ...intermediateLines.map((cells) => new Whisper(2, ...cells)),
];
