// Title: Knight Time
// Author: Sumanta Mukherjee
// Video: https://www.youtube.com/watch?v=z51ueWyCFnY
// Source: https://app.crackingthecryptic.com/sudoku/88mBm8N4JN

// Rules: normal 9x9 Sudoku, anti-knight, killer cages, thermometers (strictly
// increasing from bulb to tip, including a 4-way branching bulb at R5C5), and
// two red edge dots where one digit is divisible by the other (spoken rule in
// the video at 03:18; no negative constraint).

const shape = new Shape('9x9');

// Drawn givens from the 9x9 grid.
const givens = [
  new Given('R3C3', 6),
  new Given('R3C7', 4),
  new Given('R7C3', 5),
  new Given('R7C7', 7),
];

// Drawn dashed cages with corner totals.
const cages = [
  new Cage(15, 'R5C1', 'R5C2', 'R5C3'),
  new Cage(15, 'R5C7', 'R5C8', 'R5C9'),
  new Cage(14, 'R1C5', 'R2C5', 'R3C5'),
  new Cage(14, 'R7C5', 'R8C5', 'R9C5'),
];

// Drawn grey lines anchored at grey circular bulbs (bulb first, tip last;
// R5C3-R5C2-R5C1 is reversed from the tip-first stroke to match its R5C3 bulb).
const thermos = [
  new Thermo('R1C4', 'R1C3'),
  new Thermo('R3C5', 'R2C5', 'R1C5'),
  new Thermo('R5C7', 'R5C8', 'R5C9'),
  new Thermo('R5C3', 'R5C2', 'R5C1'),
  new Thermo('R7C5', 'R8C5', 'R9C5'),
  new Thermo('R9C6', 'R9C7'),
  new Thermo('R5C5', 'R4C4'),
  new Thermo('R5C5', 'R4C6'),
  new Thermo('R5C5', 'R6C4'),
  new Thermo('R5C5', 'R6C6'),
];

// Red edge dots: one of the two adjacent digits is divisible by the other.
// Predicate accepts (a, b) whenever a divides b or b divides a; Sudoku
// box/column uniqueness already excludes a === b on these vertical edges.
const divisibleKey = Pair.fnToKey((a, b) => a % b === 0 || b % a === 0, shape);
const redDots = [
  new Pair(divisibleKey, 'Divisible', 'R4C4', 'R5C4'),
  new Pair(divisibleKey, 'Divisible', 'R5C6', 'R6C6'),
];

return [
  shape,
  new AntiKnight(),
  ...givens,
  ...cages,
  ...thermos,
  ...redDots,
];
