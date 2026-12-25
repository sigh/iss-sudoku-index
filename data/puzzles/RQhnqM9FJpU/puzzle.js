// Title: Inclement Weather
// Author: Cris Moore
// Video: https://www.youtube.com/watch?v=RQhnqM9FJpU
// Source: https://sudokupad.app/c652wxp9l8

// Rules:
// - Normal 9x9 Sudoku (default Shape baseline).
// - Cells a knight's move apart must be different.
// - Each circled digit equals the number of times it appears in cells of its
//   cell background color (green #d3f284, yellow #fde967, or unshaded white).
//   The 8 circle overlays are white-filled with black borders and sit on the
//   8 given cells; "its color" refers to the cell background color because
//   their digits sum to 37 > 8 circles, while each color class has 27 cells
//   (green: 9 + 1 = 10, yellow: 5 + 2 = 7, white: 6 + 3 + 7 + 4 = 20).
// Omissions: none.

// Drawn givens; all 8 also carry a 0.82x0.82 circle overlay (#FFFFFF/#000000).
const CIRCLED_GIVENS = [
  ['R1C8', 5],
  ['R3C3', 2],
  ['R3C7', 6],
  ['R4C1', 9],
  ['R5C5', 3],
  ['R6C8', 1],
  ['R7C3', 7],
  ['R7C6', 4],
];

// Drawn 1x1 cell underlays partition the grid by (row + col - 2) % 3
// (1-indexed): 0 = green (#d3f284), 1 = yellow (#fde967), 2 = unshaded white.
const colorOf = (cell) => {
  const {row, col} = parseCellId(cell);
  return (row + col - 2) % 3;
};

const cellsByColor = [0, 1, 2].map((color) =>
  Array.from({length: 81}, (_, i) => makeCellId(Math.floor(i / 9) + 1, (i % 9) + 1))
    .filter((cell) => colorOf(cell) === color),
);

const colorCountConstraints = [0, 1, 2].map((color) => {
  const values = CIRCLED_GIVENS
    .filter(([cell]) => colorOf(cell) === color)
    .flatMap(([, digit]) => Array(digit).fill(digit));
  return new ContainExact(values.join('_'), ...cellsByColor[color]);
});

return [
  new Shape('9x9'),
  new AntiKnight(),
  ...CIRCLED_GIVENS.map(([cell, digit]) => new Given(cell, digit)),
  ...colorCountConstraints,
];
