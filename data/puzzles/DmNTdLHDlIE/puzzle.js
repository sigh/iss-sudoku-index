// Title: Happy Birthday to Me (12/7)
// Author: Sungori
// Video: https://www.youtube.com/watch?v=DmNTdLHDlIE
// Source: https://sudokupad.app/35b2ajgkyg

// Rules: Normal 9x9 sudoku; killer cages (distinct digits summing to the
// printed total); black Kropki dots (1:2 ratio, no negative constraint).

// Drawn killer cages (19 cages: twelve summing to 12, seven summing to 7).
const cages = [
  new Cage(12, 'R1C1', 'R1C2', 'R1C3'),
  new Cage(7, 'R2C1', 'R3C1'),
  new Cage(12, 'R2C4', 'R3C4'),
  new Cage(12, 'R2C7', 'R2C8'),
  new Cage(7, 'R1C9', 'R2C9', 'R3C9'),
  new Cage(12, 'R4C3', 'R5C3', 'R6C2', 'R6C3'),
  new Cage(12, 'R7C2', 'R7C3', 'R8C2'),
  new Cage(7, 'R8C3', 'R9C3'),
  new Cage(12, 'R4C4', 'R4C5', 'R4C6'),
  new Cage(7, 'R5C6', 'R6C6'),
  new Cage(12, 'R7C4', 'R7C5'),
  new Cage(12, 'R4C7', 'R4C8', 'R5C7'),
  new Cage(7, 'R5C8', 'R6C8'),
  new Cage(12, 'R8C7', 'R9C7'),
  new Cage(12, 'R4C1', 'R5C1'),
  new Cage(12, 'R7C7', 'R7C8', 'R7C9'),
  new Cage(7, 'R2C5', 'R3C5'),
  new Cage(7, 'R1C5', 'R1C6'),
  new Cage(12, 'R9C5', 'R9C6'),
];

// Drawn black dots on cell borders (2 dots).
const blackDots = [
  new BlackDot('R1C8', 'R1C9'),
  new BlackDot('R7C8', 'R8C8'),
];

return [
  new Shape('9x9'),
  ...cages,
  ...blackDots,
];
