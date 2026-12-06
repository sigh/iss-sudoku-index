// Title: Around and Back Again
// Author: Katie Splendor
// Video: https://www.youtube.com/watch?v=-WaOdZBxfyg
// Source: https://sudokupad.app/7y16djtnp7

// Rules encoded here, in full:
//  - Normal sudoku rules.
//  - Index lines (purple, five cells, read from the diamond end): the digit in
//    the Nth cell gives the position along the line where the digit N appears.
//  - Palindrome lines (hollow gray) read the same in both directions.
//  - Black Kropki dots: the two digits are in ratio 2:1. Only drawn dots are
//    constrained (the rules state no negative).
//  - X: the two digits sum to 10. V: the two digits sum to 5. Only drawn marks
//    are constrained (the rules state no negative).
// No omissions.

const shape = new Shape('9x9');

// Index lines, listed from the diamond end. Transcribed from the four purple
// lines; the diamonds are the underlays at R3C5, R7C5, R2C6 and R8C4.
const INDEX_LINES = [
  ['R3C5', 'R3C4', 'R3C3', 'R4C3', 'R5C3'],
  ['R7C5', 'R7C6', 'R7C7', 'R6C7', 'R5C7'],
  ['R2C6', 'R2C7', 'R2C8', 'R3C8', 'R4C8'],
  ['R8C4', 'R8C3', 'R8C2', 'R7C2', 'R6C2'],
];

// Palindrome lines, transcribed from the four gray lines.
const PALINDROMES = [
  ['R3C5', 'R3C6', 'R4C7', 'R5C7'],
  ['R5C3', 'R6C3', 'R7C4', 'R7C5'],
  ['R4C2', 'R3C2', 'R2C3'],
  ['R6C8', 'R7C8', 'R8C7'],
];

// Black Kropki dots, from the drawn black dots on cell edges.
const BLACK_DOTS = [
  ['R5C1', 'R5C2'], ['R5C8', 'R5C9'], ['R5C3', 'R5C4'], ['R2C7', 'R3C7'],
  ['R7C3', 'R8C3'], ['R2C4', 'R2C5'], ['R7C6', 'R8C6'],
];

// X and V marks, from the drawn lettered edge marks.
const X_MARKS = [['R2C3', 'R3C3'], ['R8C4', 'R9C4']];
const V_MARKS = [['R9C7', 'R9C8'], ['R6C4', 'R6C5']];

// For the cells at line positions i < j (1-based): both digits are in 1-5
// (each is a position on the five-cell line), and the cell at position i holds
// j exactly when the cell at position j holds i. The digit N then appears at
// position (digit in cell N) for every N, since cell N = d forces cell d = N.
const indexKey = (i, j) => Pair.fnToKey(
  (a, b) => a <= 5 && b <= 5 && ((a === j) === (b === i)), shape);

const indexPairs = INDEX_LINES.flatMap(line => {
  const pairs = [];
  for (let i = 1; i <= 5; i++) {
    for (let j = i + 1; j <= 5; j++) {
      pairs.push(new Pair(indexKey(i, j), `index ${i},${j}`, line[i - 1], line[j - 1]));
    }
  }
  return pairs;
});

return [
  shape,
  ...indexPairs,
  ...PALINDROMES.map(cells => new Palindrome(...cells)),
  ...BLACK_DOTS.map(cells => new BlackDot(...cells)),
  ...X_MARKS.map(cells => new X(...cells)),
  ...V_MARKS.map(cells => new V(...cells)),
];
