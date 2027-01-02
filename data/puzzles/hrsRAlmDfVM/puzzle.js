// Title: Thread
// Author: Tavaritz
// Video: https://www.youtube.com/watch?v=hrsRAlmDfVM
// Source: https://sudokupad.app/1w936jvy0e

// Rules: normal 9x9 sudoku; digits along each thermometer strictly increase
// from its bulb end; adjacent digits along the green line differ by at least 5.
// Omissions: none.

// Single given digit from the SudokuPad cell grid.
const givens = [
  ['R6C3', 9],
];

// One continuous green line (#67f067ff, thickness 9.6) from SudokuPad lines.
// Kept unsplit where it crosses R3C7 because that circle underlay matches the
// grey (#cccf) thermometer bulbs and serves as the bulb of thermometer 2.
const whisperLine = [
  'R1C1', 'R1C2', 'R1C3', 'R1C4',
  'R2C5', 'R2C6', 'R3C7', 'R4C8',
  'R4C9', 'R5C9', 'R6C8', 'R7C8',
  'R8C8', 'R9C7', 'R8C6', 'R9C5',
];

// Five grey thermometers (#cccf, thickness 19.2) from SudokuPad lines,
// each ordered from its #cccf circle underlay bulb cell to its tip.
const thermos = [
  ['R2C4', 'R2C3', 'R2C2', 'R2C1', 'R3C1', 'R3C2'],
  ['R3C7', 'R3C8', 'R3C9', 'R2C9', 'R2C8', 'R2C7', 'R2C6'],
  ['R5C6', 'R5C7', 'R5C8', 'R4C8', 'R4C7', 'R4C6', 'R4C5'],
  ['R7C5', 'R7C6', 'R7C7', 'R6C7', 'R6C6', 'R6C5', 'R6C4'],
  ['R9C2', 'R9C3', 'R9C4', 'R8C4', 'R8C3', 'R8C2', 'R8C1'],
];

return [
  new Shape('9x9'),
  ...givens.map(([cell, val]) => new Given(cell, val)),
  new Whisper(5, ...whisperLine),
  ...thermos.map(cells => new Thermo(...cells)),
];
