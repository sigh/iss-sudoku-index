// Title: Christmas Present
// Author: GiAnMMV
// Video: https://www.youtube.com/watch?v=vzm61CnJ-Zw
// Source: https://sudokupad.app/itgu8dpcrb

// Rules:
// - Classic Sudoku: every row, column and 3x3 box contains 1-9.
// - German Whispers: adjacent digits along a green line differ by at least 5.
// - Parity Lines: adjacent digits along a red line have opposite parity (odd/even).
// - Kropki: white dot = consecutive; black dot = 1:2 ratio (no negative constraint).
//
// Drawn geometry (9x9 grid, cellSize = 64): diagonal crossings on both the green
// cube and red bow pass through exact lattice corners. The red ribbon terminates
// at (176,472) and (400,472) on the green cube's bottom edges (0.375 cells inside
// R8C3 and R8C7, 0.28 from each cell centre), so both endpoint cells are included.

// From green SVG path (#67f067ff): isometric cube outer hexagon, middle V, centre edge.
const greenLines = [
  [
    'R4C2', 'R3C3', 'R3C4', 'R2C5', 'R3C6', 'R3C7',
    'R4C8', 'R5C8', 'R6C8', 'R7C8', 'R8C7', 'R8C6',
    'R9C5', 'R8C4', 'R8C3', 'R7C2', 'R6C2', 'R5C2',
    'R4C2',
  ],
  ['R4C2', 'R5C3', 'R5C4', 'R6C5', 'R5C6', 'R5C7', 'R4C8'],
  ['R6C5', 'R7C5', 'R8C5', 'R9C5'],
];

// From red SVG path (#f66f): closed bow loop, vertical stem, and front ribbon.
const redLines = [
  [
    'R3C5', 'R2C6', 'R2C7', 'R3C7', 'R4C6',
    'R4C5', 'R4C4', 'R3C3', 'R2C3', 'R2C4',
    'R3C5',
  ],
  ['R3C5', 'R4C5', 'R5C5'],
  [
    'R8C3', 'R7C3', 'R6C3', 'R5C3', 'R5C4',
    'R5C5', 'R5C6', 'R5C7', 'R6C7', 'R7C7', 'R8C7',
  ],
];

// From black (#000000) circle overlays on vertical cell edges.
const blackDots = [
  ['R1C3', 'R1C4'],
  ['R6C4', 'R6C5'],
  ['R9C4', 'R9C5'],
];

// From white (#FFFFFF, black border) circle overlays on vertical cell edges.
const whiteDots = [
  ['R1C6', 'R1C7'],
  ['R6C5', 'R6C6'],
  ['R9C5', 'R9C6'],
];

return [
  new Shape('9x9'),
  ...greenLines.map(cells => new Whisper(5, ...cells)),
  ...redLines.map(cells => new Modular(2, ...cells)),
  ...blackDots.map(([a, b]) => new BlackDot(a, b)),
  ...whiteDots.map(([a, b]) => new WhiteDot(a, b)),
];
