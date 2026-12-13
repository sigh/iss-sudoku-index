// Title: A Vicious Combination
// Author: Unknown
// Video: https://www.youtube.com/watch?v=cooEIfavSks
// Source: https://tinyurl.com/y7wcqvqq

// Rules (from video description "Arrow Sandwich Sudoku, which will definitely
// need you to think outside the box!", drawn art, and clue arithmetic):
// - Standard 9x9 Sudoku (1-9 in each row, column, and 3x3 box).
// - Sandwich Sudoku: outside top/left numbers give the sum of digits strictly
//   between 1 and 9 in that column/row (values 0..32 match sandwich bounds).
// - Arrow Sudoku extending into the sandwich-clue margin: values along an arrow
//   shaft sum to the value in its circle; digits may repeat on a shaft (the
//   4-cell shaft summing to 32 exceeds 9+8+7+6 = 30). Outside margin cells
//   touched by arrows carry that row/column's sandwich sum (the 21-arrow from
//   top of C5 passes through top of C4 into R1C4-R2C4, where R1C4+R2C4 <= 17).
// Omissions: none.

const shape = new Shape('9x9');
const geometry = cellGeometry(shape);
const graph = cellGraph(shape);
const rows = graph.rows();
const cols = graph.columns();

// Drawn in-grid givens (translated from 10x10 canvas R2C2..R10C10 to 9x9 board).
const givens = [
  new Given('R7C7', 8),
  new Given('R8C1', 4),
];

// Drawn outside sandwich sums on the top (C2, C3, C5, C8) and left (R1, R2, R4, R6, R7, R9).
const sandwiches = [
  ...[[2, 0], [3, 23], [5, 21], [8, 0]].map(
    ([c, sum]) => Sandwich.fromCells(sum, cols[c - 1], geometry)),
  ...[[1, 12], [2, 23], [4, 32], [6, 0], [7, 3], [9, 0]].map(
    ([r, sum]) => Sandwich.fromCells(sum, rows[r - 1], geometry)),
];

// Drawn arrows wholly inside the 9x9 grid.
const innerArrows = [
  new Arrow('R9C1', 'R9C2', 'R9C3'),
  new Arrow('R7C9', 'R8C9', 'R8C8'),
  new Arrow('R6C6', 'R7C6', 'R8C6', 'R8C5'),
];

// Drawn arrows rooted on given outside sandwich clues with shafts inside the 9x9 grid.
const givenBulbArrows = [
  new Sum(23, 'R1C3', 'R2C3', 'R3C3', 'R4C3', 'R5C3', 'R5C2'),
  new Sum(32, 'R5C1', 'R6C2', 'R7C3', 'R7C4'),
  new Sum(12, 'R1C1', 'R1C2'),
];

// Scans a column top-to-bottom to enforce sandwich(col) + R1 + R2 === 21 for the
// arrow from top C5 (21) through top C4 into R1C4-R2C4.
// State: pos (0 before R1, 1 before R2, 2 after), phase (0/1/2 endpoints of {1,9} seen),
// sum (running arrow shaft R1+R2 plus digits strictly between 1 and 9; R2 counts twice
// when R1 is 1 or 9 and R2 is not).
const sandwichPlusFirstTwo21 = NFA.encodeSpec({
  startState: { pos: 0, phase: 0, sum: 0 },
  transition: ({ pos, phase, sum }, v) => {
    const isEnd = v === 1 || v === 9;
    let nextPhase = phase;
    if (isEnd) {
      if (phase === 2) return undefined;
      nextPhase = phase + 1;
    }
    let nextSum = sum;
    if (pos < 2) nextSum += v;
    if (phase === 1 && !isEnd) nextSum += v;
    if (nextSum > 21) return undefined;
    if (nextPhase === 2 && nextSum !== 21) return undefined;
    return { pos: Math.min(pos + 1, 2), phase: nextPhase, sum: nextSum };
  },
  accept: ({ pos, phase, sum }) => pos === 2 && phase === 2 && sum === 21,
}, shape);

// Scans a column top-to-bottom to enforce sandwich(col) === R1 + R2 for the
// blank-bulb arrows at top of C6 (-> R1C6-R2C6) and top of C9 (-> R1C9-R2C9).
// State: pos (0/1/2), phase (0/1/2 endpoints of {1,9} seen), diff = sandwich - (R1 + R2).
const sandwichEqualsFirstTwo = NFA.encodeSpec({
  startState: { pos: 0, phase: 0, diff: 0 },
  transition: ({ pos, phase, diff }, v) => {
    const isEnd = v === 1 || v === 9;
    let nextPhase = phase;
    if (isEnd) {
      if (phase === 2) return undefined;
      nextPhase = phase + 1;
    }
    let nextDiff = diff;
    if (pos < 2) nextDiff -= v;
    if (phase === 1 && !isEnd) nextDiff += v;
    if (nextDiff > 0) return undefined;
    if (nextPhase === 2 && nextDiff !== 0) return undefined;
    return { pos: Math.min(pos + 1, 2), phase: nextPhase, diff: nextDiff };
  },
  accept: ({ pos, phase, diff }) => pos === 2 && phase === 2 && diff === 0,
}, shape);

const outsideSandwichArrows = [
  new NFA(sandwichPlusFirstTwo21, 'C4 sandwich + R1C4 + R2C4 = 21', cols[3]),
  new NFA(sandwichEqualsFirstTwo, 'C6 sandwich = R1C6 + R2C6', cols[5]),
  new NFA(sandwichEqualsFirstTwo, 'C9 sandwich = R1C9 + R2C9', cols[8]),
];

return [
  shape,
  ...givens,
  ...sandwiches,
  ...innerArrows,
  ...givenBulbArrows,
  ...outsideSandwichArrows,
];
