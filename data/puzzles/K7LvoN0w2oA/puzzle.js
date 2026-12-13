// Title: Killer Palindrome for 02/02/2020
// Author: Scott Strosahl
// Video: https://www.youtube.com/watch?v=K7LvoN0w2oA
// Source: https://cracking-the-cryptic.web.app/sudoku/p8b67RB9J9

// Rules (from the video's on-screen rules panel):
// - Normal killer sudoku rules apply: digits 1-9 in each row, column, and 3x3
//   box; cells in cages sum to the top-left clue without repeating digits.
// - The 15 light-grey shaded squares form a palindromic chain.
// - Cells separated by a black dot differ in value by exactly 2 (no negative
//   constraint).

const shape = new Shape('9x9');

// 16 killer cages from the drawn dashed cages (66 unshaded cells).
const cages = [
  [25, 'R1C1', 'R1C2', 'R1C3', 'R2C1', 'R2C2', 'R2C3'],
  [12, 'R3C1', 'R3C2'],
  [22, 'R1C4', 'R1C5', 'R1C6'],
  [21, 'R1C7', 'R1C8', 'R1C9', 'R2C9'],
  [24, 'R2C7', 'R2C8', 'R3C8', 'R3C9', 'R4C9'],
  [23, 'R4C1', 'R5C1', 'R6C1', 'R7C1', 'R8C1', 'R9C1'],
  [20, 'R4C2', 'R5C2', 'R5C3', 'R6C2'],
  [22, 'R6C3', 'R7C2', 'R7C3'],
  [22, 'R8C2', 'R9C2', 'R9C3'],
  [12, 'R9C4', 'R9C5', 'R9C6'],
  [20, 'R8C9', 'R9C7', 'R9C8', 'R9C9'],
  [22, 'R7C8', 'R7C9', 'R8C8'],
  [20, 'R4C8', 'R5C8', 'R5C9', 'R6C8', 'R6C9'],
  [22, 'R5C7', 'R6C6', 'R6C7', 'R7C5', 'R7C6', 'R7C7'],
  [12, 'R3C4', 'R3C5', 'R3C6'],
  [21, 'R4C4', 'R4C5', 'R4C6', 'R5C4', 'R5C5', 'R6C4'],
];

// 15 light-grey (#CFCFCF) shaded underlay cells tracing the numeral 2.
// Under king's-move adjacency, R4C3 and R8C7 are the only degree-1 endpoints
// and R8C3 has degree 2 (R7C4, R8C4), fixing this traversal uniquely up to
// reversal (which is equivalent for a palindrome).
const palindromeCells = [
  'R4C3', 'R3C3', 'R2C4', 'R2C5', 'R2C6',
  'R3C7', 'R4C7', 'R5C6', 'R6C5', 'R7C4',
  'R8C3', 'R8C4', 'R8C5', 'R8C6', 'R8C7',
];

// 6 solid black edge dot overlays.
const diff2Dots = [
  ['R2C1', 'R3C1'],
  ['R3C4', 'R3C5'],
  ['R4C3', 'R4C4'],
  ['R4C9', 'R5C9'],
  ['R7C4', 'R8C4'],
  ['R9C3', 'R9C4'],
];

// Rules define black dots as |a - b| === 2 (not 2:1 Kropki), with no negative
// constraint, so use Pair per marked edge rather than BlackDot.
const diff2Key = Pair.fnToKey((a, b) => Math.abs(a - b) === 2, shape);

return [
  shape,
  ...cages.map(([total, ...cells]) => new Cage(total, ...cells)),
  new Palindrome(...palindromeCells),
  ...diff2Dots.map(([a, b]) => new Pair(diff2Key, 'Diff2', a, b)),
];
