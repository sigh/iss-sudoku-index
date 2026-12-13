// Title: Thermo Miracle Sudoku
// Author: Wei-Hwa Huang and Bram Cohen
// Video: https://www.youtube.com/watch?v=Tv-48b-KuxI
// Source: https://cracking-the-cryptic.web.app/sudoku/bDQtpNhg4h

// Rules: Normal 9x9 sudoku, Anti-Knight, Anti-King, Orthogonal Non-Consecutive,
// and standard thermometers (digits strictly increase from the bulb).
// Rules source: spoken video rules (05:14-05:35).

// Drawn grey (#CFCFCF) thermometers with circular bulbs at R3C7 and R7C4.
const thermos = [
  new Thermo('R3C7', 'R2C7'),
  new Thermo('R7C4', 'R7C3', 'R7C2'),
];

return [
  new Shape('9x9'),
  new AntiKnight(),
  new AntiKing(),
  new AntiConsecutive(),
  ...thermos,
];
